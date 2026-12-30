import {
  ref,
  reactive,
  computed,
  watch,
  nextTick,
  getCurrentInstance,
  onMounted,
  onUnmounted,
} from 'vue';
import { getRegExp, engToKor, korToEng } from 'korean-regexp';
import { resolveTeleportTarget } from '@/common/utils.teleport';
import Z_INDEX from '@/common/zIndex';

export const useModel = () => {
  const { props, emit } = getCurrentInstance();

  /**
   * Select 컴포넌트의 v-model 값
   * single 모드 : modelValue(String), 없는 경우 null
   * multiple 모드 : modelValue(Array), 없는 경우 []
   */
  const singleMv = {
    get: () => {
      if (props.items.some((v) => v.value === props.modelValue)) {
        return props.modelValue;
      }
      return null;
    },
    set: (value) => emit('update:modelValue', value),
  };
  const multiMv = {
    get: () => {
      if (Array.isArray(props.modelValue)) {
        return props.modelValue;
      }
      return [];
    },
    set: (value) => emit('update:modelValue', value),
  };
  const mv = computed(!props.multiple ? singleMv : multiMv);

  /**
   * 현재 select에서 선택된 항목들
   * single 모드 : { name: 'name', value: 'value' }
   * multiple 모드 : [{ name: 'name', value: 'value' }, {...}]
   */
  const singleSm = () => props.items.find((v) => v.value === mv.value)?.name;
  const multipleSm = () => props.items.filter((v) => props.modelValue.includes(v.value));
  const selectedModel = computed(!props.multiple ? singleSm : multipleSm);

  const computedPlaceholder = computed(() => {
    if (!props.multiple) {
      return props.placeholder;
    }
    return mv.value.length ? null : props.placeholder;
  });

  /**
   * clearable 모드일 때, 항목(mv) 전체 삭제 아이콘 존재여부
   */
  const singleIci = () => mv.value;
  const multipleIci = () => mv.value.length;
  const isClearableIcon = computed(!props.multiple ? singleIci : multipleIci);

  /**
   * clearable모드일 때 [x] 아이콘 클릭 시 mv값을 초기화
   */
  const removeAllMv = () => {
    if (!props.disabled) {
      if (!props.multiple) {
        mv.value = null;
      } else {
        mv.value.splice(0);
        mv.value = [...mv.value];
      }
    }
  };

  /**
   * 해당 컴포넌트의 v-model값이 변경(change)되는 이벤트
   */
  const changeMv = async () => {
    await nextTick();
    emit('change', mv.value);
  };

  /**
   * multiple 모드인 경우 선택된 value를 mv에서 삭제하는 로직
   * @param val - tagWrapper에서 [x]클릭된 목록의 value
   */
  const removeMv = async (val) => {
    if (!props.disabled) {
      const idx = mv.value.indexOf(val);
      mv.value.splice(idx, 1);
      mv.value = [...mv.value];
      await changeMv();
    }
  };

  return {
    mv,
    selectedModel,
    computedPlaceholder,
    isClearableIcon,
    removeAllMv,
    removeMv,
    changeMv,
  };
};

export const useDropdown = (param) => {
  const { props } = getCurrentInstance();
  const { mv, changeMv } = param;

  const isDropbox = ref(false);
  const filterTextRef = ref(props.filterText);
  const select = ref(null);
  const selectWrapper = ref(null);
  const dropbox = ref(null);
  const itemWrapper = ref(null);
  const dropboxWidth = ref('100%');
  const initialDropboxWidth = ref(null);
  const dropboxPosition = reactive({
    top: 0,
    left: 'auto',
  });
  // open 시점에 결정한 flip 방향. dropbox가 열려있는 동안 multiple+checkable 등에서
  // wrapper height가 변할 때마다 flip 재판정으로 위/아래 점프해 컨테이너 경계 밖으로
  // dropbox가 잘리는 문제를 막기 위해 유지한다 (native select와 동일 UX).
  const isDropTop = ref(false);

  // teleport target은 dropbox가 열리는 시점에 clickSelectInput에서 동기적으로 resolve한다.
  // (Select보다 늦게 마운트되는 target도 잡히도록 매 open 시 재평가)
  const teleportTarget = ref('body');
  // Teleported dropdowns sit above ev-window (max 749) and below message boxes (901).
  const teleportedStyle = { zIndex: Z_INDEX.POPUP };

  /**
   * 검색어 하나로 매처 목록을 만든다.
   * 원문 / 영→한 / 한→영 세 가지를 모두 시도해야 초성·자판 변환 검색이 걸린다 (PR #1405).
   * 필터와 하이라이트가 이 매처를 공유해야 필터에 걸린 이유가 그대로 강조된다.
   * @param {string} trimText - 공백 제거된 검색어
   * @param {{ global?: boolean }} [options] - getRegExp 에 그대로 전달할 옵션
   * @returns {RegExp[]} - 매처 목록 (빈 검색어면 [])
   */
  const getMatchers = (trimText, options) => {
    if (!trimText) {
      return [];
    }
    return [trimText, engToKor(trimText), korToEng(trimText)]
      .filter(Boolean)
      .map((text) => getRegExp(text, options));
  };

  /**
   * filterable 모드 시 인풋박스에 입력된 텍스트가 포함된 목록 가져오기
   * @param val - filterable 모드 시 인풋박스에 입력된 텍스트
   * @returns [] - 필터링 결과의 목록
   */
  const filteredItems = computed(() => {
    // trim 전 값으로 가드하면 공백만 입력된 '   ' 가 통과해 매처가 비고 결과가 전멸한다.
    const trimText = filterTextRef.value?.trim();
    if (!trimText || !props.filterable) {
      return props.items;
    }
    const matchers = getMatchers(trimText);

    return props.items.filter(({ name }) => matchers.some((re) => name.search(re) > -1));
  });

  /**
   * 강조 활성 여부. 비활성이면 splitByMatch 가 단일 plain 조각만 반환해
   * highlight 미지정 사용처의 렌더링이 기존과 동일하게 유지된다.
   */
  const isHighlightMatch = computed(
    () => !!props.highlight?.match && props.filterable && !!filterTextRef.value?.trim(),
  );

  /**
   * 강조 구간 탐색용 global 매처.
   * getRegExp 는 기본값이 i 플래그뿐이라 exec 를 반복해도 첫 매칭만 나오므로 global 로 컴파일한다.
   * splitByMatch 가 항목마다 호출되는 탓에 여기서 만들지 않으면 항목 수만큼 재컴파일된다
   * (항목 300개 기준 키 입력 1회당 900개 → 3개).
   */
  const globalMatchers = computed(() =>
    getMatchers(filterTextRef.value?.trim(), { global: true }),
  );

  /**
   * 항목 이름을 강조/비강조 조각으로 분해한다.
   * 세 매처의 매칭 구간을 모두 모아 병합하므로 이름 안에 여러 번 등장해도 전부 강조된다.
   * @param {string} name - 항목 이름
   * @returns {{ text: string, matched: boolean }[]} - 순서가 보존된 조각 목록
   */
  const splitByMatch = (name) => {
    const plain = [{ text: name, matched: false }];
    if (typeof name !== 'string' || !name) {
      return plain;
    }

    const ranges = [];
    globalMatchers.value.forEach((globalRe) => {
      // 항목마다 같은 인스턴스를 공유하므로 리셋하지 않으면 다음 항목의 강조가 누락된다.
      globalRe.lastIndex = 0;
      let matched = globalRe.exec(name);
      while (matched) {
        if (matched[0].length) {
          ranges.push([matched.index, matched.index + matched[0].length]);
        } else {
          // zero-length 매칭은 lastIndex 가 전진하지 않아 무한 루프가 된다.
          globalRe.lastIndex += 1;
        }
        matched = globalRe.exec(name);
      }
    });

    if (!ranges.length) {
      return plain;
    }

    // 시작 위치 기준 정렬 후 겹치거나 맞닿은 구간을 병합한다.
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [ranges[0]];
    ranges.slice(1).forEach(([start, end]) => {
      const last = merged[merged.length - 1];
      if (start <= last[1]) {
        last[1] = Math.max(last[1], end);
      } else {
        merged.push([start, end]);
      }
    });

    const chunks = [];
    let cursor = 0;
    merged.forEach(([start, end]) => {
      if (start > cursor) {
        chunks.push({ text: name.slice(cursor, start), matched: false });
      }
      chunks.push({ text: name.slice(start, end), matched: true });
      cursor = end;
    });
    if (cursor < name.length) {
      chunks.push({ text: name.slice(cursor), matched: false });
    }
    return chunks;
  };

  /**
   * filteredItems 와 인덱스가 1:1로 대응하는 강조 조각 목록.
   * 템플릿에서 splitByMatch 를 직접 호출하면 검색어가 그대로여도 리스트가 리렌더될 때마다
   * 전 항목이 다시 분해되므로, computed 로 올려 filteredItems/검색어가 바뀔 때만 계산한다.
   * 강조 비활성 시 빈 배열 — v-if="isHighlightMatch" 가드 하위에서만 참조되므로 분해 비용이 없다.
   * @type {import('vue').ComputedRef<{ text: string, matched: boolean }[][]>}
   */
  const itemChunks = computed(() => {
    if (!isHighlightMatch.value) {
      return [];
    }
    return filteredItems.value.map(({ name }) => splitByMatch(name));
  });

  /**
   * 매칭 구간 inline 색상. 미지정 시 null 을 반환해 SCSS 의 테마 primary 기본값이 적용된다.
   */
  const highlightStyle = computed(() =>
    props.highlight?.color ? { color: props.highlight.color } : null,
  );

  /**
   * filterable 에서 text input 이벤트 핸들러.
   * IME(한글) 조합 중에도 그대로 갱신한다 — 조합 중 갱신을 보류하면 입력창 글자와
   * 목록/강조가 어긋난다. Vue 는 바인딩 값이 DOM 값과 같으면 :value 를 다시 쓰지 않아
   * 조합 버퍼는 끊기지 않는다.
   */
  const changeFilterText = (e) => {
    filterTextRef.value = e?.target?.value;
  };

  /**
   * dropbox flip 판단에 쓰일 가장 가까운 clip 경계 ancestor를 찾는다.
   * overflow-y가 visible이 아닌 ancestor(auto/scroll/overlay/hidden/clip)는 모두
   * 세로 방향으로 dropbox를 잘라낸다 — 스크롤 가능 여부와 무관하게 그렇다.
   * 가장 가까운 clip 경계를 잡아야 dropTop/dropDown을 정확히 결정할 수 있다.
   * (예: overflow:auto 패널 안에 overflow:hidden 카드가 중첩된 레이아웃에서,
   *  바깥 auto 만 잡으면 select가 카드 안에서 flip 방향이 카드 경계와 어긋난다.)
   * 못 찾으면 viewport(document.documentElement)로 폴백.
   * @param {HTMLElement | null | undefined} el
   * @returns {HTMLElement}
   */
  const findClipBoundary = (el) => {
    let parent = el?.parentElement;
    while (parent && parent !== document.documentElement) {
      const cs = window.getComputedStyle(parent);
      if (/(auto|scroll|overlay|hidden|clip)/.test(cs.overflowY)) {
        return parent;
      }
      parent = parent.parentElement;
    }
    return document.documentElement;
  };

  /**
   * dropdown box 위치 변경하는 메소드
   * @param {{ recomputeDirection?: boolean }} [options]
   *  - recomputeDirection: true 면 spaceAbove/spaceBelow 기준으로 flip 방향을 새로 결정한다.
   *    open / window resize 처럼 컨텍스트 자체가 바뀌는 트리거에서만 true.
   *    false 면 isDropTop.value(open 시점 결정값)를 유지하고 position만 갱신한다.
   *    (multiple+checkable에서 tag wrap으로 wrapper가 늘어나거나, filterable에서 검색어
   *     입력/삭제로 dropbox 크기가 바뀌어도 open 시점의 방향이 유지되어 점프하지 않도록)
   */
  const changeDropboxPosition = async ({ recomputeDirection = false } = {}) => {
    await nextTick();
    if (!selectWrapper.value || !dropbox.value) {
      return;
    }
    const selectRect = selectWrapper.value.getBoundingClientRect();
    const selectHeight = selectRect.height;
    const selectY = selectRect.y;
    const dropboxHeight = dropbox.value.getBoundingClientRect().height;

    // teleport 모드는 dropbox가 body로 옮겨져 부모(예: ev-window) 컨테이너 경계의
    // overflow:hidden 영향을 받지 않으므로 viewport만 기준으로 flip 계산하고
    // position:fixed + viewport 절대 좌표를 사용한다.
    if (props.teleport) {
      const viewportHeight = document.documentElement.clientHeight;
      if (recomputeDirection) {
        const spaceAbove = selectRect.top;
        const spaceBelow = viewportHeight - selectRect.bottom;
        const overflowsBottom = dropboxHeight > spaceBelow;
        // 위로 펼쳐도 충분히 들어갈 때에 한해서만 위로. 양쪽 모두 부족하면 아래로 —
        // teleport는 viewport에 position:fixed 라 위로 빠져나가면 페이지 스크롤로
        // 도달 불가능한 반면, 아래는 페이지 스크롤로 도달 가능하기 때문.
        isDropTop.value = overflowsBottom && spaceAbove > spaceBelow && spaceAbove >= dropboxHeight;
      }
      dropboxPosition.top = isDropTop.value
        ? `${selectRect.top - dropboxHeight}px` // dropTop
        : `${selectRect.bottom}px`; // dropDown
      dropboxPosition.left = `${selectRect.left}px`;
      return;
    }

    if (recomputeDirection) {
      const container = findClipBoundary(selectWrapper.value);
      const isViewport = container === document.documentElement;
      const containerRect = container.getBoundingClientRect();
      const viewportHeight = document.documentElement.clientHeight;
      // ev-window를 viewport 밖으로 드래그한 경우처럼 컨테이너가 viewport를 벗어날 수 있으므로
      // 컨테이너 경계와 viewport 경계의 교집합을 실제 가시 영역으로 사용한다.
      const bottomBoundary = isViewport
        ? viewportHeight
        : Math.min(containerRect.bottom, viewportHeight);
      const topBoundary = isViewport ? 0 : Math.max(containerRect.top, 0);

      const spaceAbove = selectY - topBoundary;
      const spaceBelow = bottomBoundary - (selectY + selectHeight);
      const overflowsBottom = dropboxHeight > spaceBelow;

      // 아래가 부족하고 위쪽이 dropbox 전체를 담을 수 있을 때에 한해 위로 펼친다.
      // 양쪽 모두 부족하면 아래로 — 위로 빠져나간 영역은 스크롤로 도달하기 어려운 반면
      // 아래로 잘린 영역은 페이지/컨테이너 스크롤로 접근 가능하기 때문 (teleport와 동일 룰).
      isDropTop.value = overflowsBottom && spaceAbove > spaceBelow && spaceAbove >= dropboxHeight;
    }

    if (isDropTop.value) {
      dropboxPosition.top = `-${dropboxHeight}px`; // dropTop
    } else {
      dropboxPosition.top = `${selectHeight}px`; // dropDown
    }
    dropboxPosition.left = 'auto';
  };

  /**
   * dropdown box 내 선택한 첫번째 아이템을 스크롤 가장 위로 올리는 메소드
   */
  const scrollToSelectedItem = () => {
    if (!itemWrapper.value?.children[0]?.children?.length) {
      return;
    }
    const SELECTED_CLS = 'selected';
    const childEls = itemWrapper.value.children[0].children;
    const wrapperOffsetTop = itemWrapper.value.offsetTop;
    let childEl = null;
    for (let i = 0; i < childEls.length; i++) {
      childEl = childEls[i];
      if (childEl.classList.contains(SELECTED_CLS)) {
        if (!childEl.offsetTop) {
          return;
        }
        itemWrapper.value.scrollTop = childEl.offsetTop - wrapperOffsetTop;
        break;
      }
    }
  };

  const calculateDropboxWidth = async () => {
    if (itemWrapper.value && dropbox.value) {
      await nextTick();

      if (
        initialDropboxWidth.value === null ||
        initialDropboxWidth.value !== selectWrapper.value.offsetWidth
      ) {
        initialDropboxWidth.value = selectWrapper.value.offsetWidth;
      }

      // 비-teleport에서 이전 측정에서 늘어난 dropboxWidth가 남아있으면
      // .ev-select-dropbox-item이 그 폭으로 stretch되어 item.scrollWidth가 실제 content
      // 너비가 아닌 stretch된 폭으로 측정된다 → 너비가 줄어드는 방향으로 재계산되지 않음.
      // wrapper 폭(=base)으로 리셋한 뒤 한 프레임 기다리고 측정해, ev-window 축소 후
      // 재오픈/리사이즈 시 dropbox가 새 wrapper 폭에 맞게 줄어들도록 한다.
      // teleport 모드는 매 open마다 clickSelectInput이 rect.width로 동기화하므로 이 리셋이
      // 필요 없다.
      if (!props.teleport) {
        dropboxWidth.value = `${initialDropboxWidth.value}px`;
        await nextTick();
      }

      const items = itemWrapper.value.querySelectorAll('.ev-select-dropbox-item');
      let maxWidth = 0;

      items.forEach((item) => {
        const itemWidth = item.scrollWidth;
        if (itemWidth > maxWidth) {
          maxWidth = itemWidth;
        }
      });

      const { borderLeftWidth, borderRightWidth } = window.getComputedStyle(dropbox.value);
      const borderXWidth = parseInt(borderLeftWidth) + parseInt(borderRightWidth);

      const scrollbarWidth = itemWrapper.value.offsetWidth - itemWrapper.value.clientWidth;
      maxWidth += scrollbarWidth + borderXWidth;

      const windowWidth = window.innerWidth;
      const dropboxRect = dropbox.value.getBoundingClientRect();
      const dropboxLeft = dropboxRect.left;
      const maxAllowedWidth = windowWidth - dropboxLeft - 20;

      const finalWidth = Math.max(Math.min(maxWidth, maxAllowedWidth), initialDropboxWidth.value);

      dropboxWidth.value = `${finalWidth}px`;
    } else {
      dropboxWidth.value = '100%';
    }
  };

  watch(
    () => isDropbox.value,
    async (cur) => {
      if (cur) {
        await scrollToSelectedItem();
        await calculateDropboxWidth();
      }
    },
  );

  watch(
    () => filteredItems.value,
    async () => {
      // filter 결과 변경으로 dropbox 크기가 바뀌면 dropTop 모드의 좌표(top)가 달라지므로
      // position만 재계산한다. 방향(isDropTop)은 open 시점 값을 유지해 검색어 입력/삭제로
      // dropDown ↔ dropTop 점프가 발생하지 않도록 한다.
      await changeDropboxPosition();
    },
  );

  /**
   * 인풋박스 클릭 이벤트
   * props로 받는 항목이 없는 경우 return처리
   * 인풋박스 위 클릭된 이벤트위치로 드롭박스의 사이즈, 위치를 계산
   */
  const clickSelectInput = async () => {
    if (props.items.length && !props.disabled) {
      isDropbox.value = !isDropbox.value;
      if (isDropbox.value) {
        // teleport 모드는 body에 옮겨지므로 target/초기 너비/위치를 동기적으로 잡아
        // 첫 렌더 프레임에서 body 전체 너비로 펼쳐졌다가 줄어드는 깜빡임을 막는다.
        if (props.teleport) {
          teleportTarget.value = resolveTeleportTarget(props.teleport, 'EvSelect');
          if (selectWrapper.value) {
            const rect = selectWrapper.value.getBoundingClientRect();
            dropboxWidth.value = `${rect.width}px`;
            dropboxPosition.top = `${rect.bottom}px`;
            dropboxPosition.left = `${rect.left}px`;
          }
        }
        // open 시점에 flip 방향을 결정. 이후 wrapper height 변화에도 방향은 유지된다.
        await changeDropboxPosition({ recomputeDirection: true });
      }
    }
  };

  /**
   * 드롭박스 외부 클릭 이벤트
   * filterable 모드인 경우는 필터링텍스트를 비운다.
   */
  const clickOutsideDropbox = () => {
    if (props.filterable) {
      filterTextRef.value = '';
    }
    isDropbox.value = false;
  };

  const allCheck = ref(false);
  const changeAllCheck = (isCheckBoxLabel) => {
    if (!isCheckBoxLabel) {
      allCheck.value = !allCheck.value;
    }
    if (allCheck.value) {
      mv.value = filteredItems.value.filter((item) => !item.disabled).map((item) => item.value);
    } else {
      mv.value = [];
    }
  };
  /**
   * 항목 클릭하여 선택하는 이벤트
   * 항목 내 disabled인 경우 클릭 로직을 타지 않게 한다.
   * multiple 모드가 아닌경우 리스트 클릭 시 드롭박스를 닫는다.
   * @param val - clicked item value
   */
  const singleClickItem = (val) => {
    if (props.filterable) {
      filterTextRef.value = '';
    }
    isDropbox.value = false;
    if (mv.value !== val) {
      mv.value = val;
      changeMv();
    }
  };
  const multipleClickItem = (val) => {
    if (props.filterable) {
      filterTextRef.value = '';
    }
    if (!mv.value.includes(val)) {
      mv.value.push(val);
    } else {
      const idx = mv.value.indexOf(val);
      mv.value.splice(idx, 1);
    }
    allCheck.value =
      mv.value.length === filteredItems.value.filter((item) => !item.disabled).length;
    mv.value = [...mv.value];
    changeMv();
  };
  const clickItem = !props.multiple ? singleClickItem : multipleClickItem;

  /**
   * 선택된 아이템을 구별하는 메소드
   * @param val
   * @returns {boolean | array}
   */
  const singleSelectedCls = (val) => val === mv.value;
  const multipleSelectedCls = (val) => mv.value.includes(val);
  const selectedItemClass = !props.multiple ? singleSelectedCls : multipleSelectedCls;

  watch(
    () => mv.value,
    (curr) => {
      if (props.multiple && props.checkable) {
        if (curr.length === 0) {
          allCheck.value = false;
        } else {
          allCheck.value =
            curr.length === filteredItems.value.filter((item) => !item.disabled).length;
        }
        changeDropboxPosition();
      }
    },
  );

  // teleport 모드에서는 viewport resize 시 dropbox를 닫는다 (native select와 동일 UX).
  // non-teleport 모드는 dropbox가 wrapper 내부에 있어 자연스럽게 따라가므로 기존
  // 너비/위치 재계산을 유지.
  const handleResize = () => {
    if (!isDropbox.value) {
      return;
    }
    if (props.teleport) {
      clickOutsideDropbox();
      return;
    }
    calculateDropboxWidth();
    // viewport 변화는 ancestor 가시 영역도 같이 바뀌므로 flip 재판정.
    changeDropboxPosition({ recomputeDirection: true });
  };

  // teleport 모드에서는 dropbox가 body에 고정(position:fixed)되므로
  // ev-window content 등 스크롤 가능한 ancestor가 스크롤되면 select와 dropbox 위치가 어긋난다.
  // 위치 재계산 대신 닫는다(native select와 동일한 UX). 단 dropbox 내부 스크롤
  // (필터 input 포커싱, item 리스트 스크롤)이나 select root 내부 스크롤
  // (tagMaxRows로 인한 tag wrapper 내부 scroll 등)은 닫기 트리거에서 제외한다.
  const handleScroll = (event) => {
    if (!isDropbox.value) {
      return;
    }
    // event.target이 window/document인 페이지-레벨 scroll은 외부 스크롤로 간주해 닫는다.
    // Element이면서 dropbox 내부 또는 select root 내부에서 발생한 scroll은 무시.
    const target = event.target;
    const isInternal =
      target instanceof Element &&
      (dropbox.value?.contains(target) || select.value?.contains(target));
    if (isInternal) {
      return;
    }
    clickOutsideDropbox();
  };

  onMounted(() => {
    window.addEventListener('resize', handleResize);
  });

  onUnmounted(() => {
    window.removeEventListener('resize', handleResize);
  });

  // teleport 모드 + dropbox open일 때만 scroll listener를 활성화한다.
  // dropbox가 닫혀있는 동안 capture-phase scroll 핸들러가 페이지 전체 스크롤마다 호출되는
  // 비용을 피한다.
  watch(
    () => !!props.teleport && isDropbox.value,
    (active, _prev, onCleanup) => {
      if (!active) {
        return;
      }
      window.addEventListener('scroll', handleScroll, { capture: true, passive: true });

      onCleanup(() => {
        window.removeEventListener('scroll', handleScroll, { capture: true });
      });
    },
  );

  return {
    select,
    selectWrapper,
    dropbox,
    itemWrapper,
    isDropbox,
    dropboxPosition,
    filterTextRef,
    filteredItems,
    isHighlightMatch,
    itemChunks,
    highlightStyle,
    clickSelectInput,
    clickOutsideDropbox,
    changeFilterText,
    changeDropboxPosition,
    clickItem,
    selectedItemClass,
    allCheck,
    changeAllCheck,
    dropboxWidth,
    teleportTarget,
    teleportedStyle,
  };
};
