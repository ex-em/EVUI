<template>
  <div class="ev-menu-list">
    <ul class="ev-menu-ul" :style="popupStyle">
      <li
        v-for="(item, idx) in items"
        v-show="!item.hidden"
        :key="`${item.value}_${idx}`"
        class="ev-menu-li"
        :class="{ disabled: item.disabled, [item.itemClass]: item.itemClass }"
        @click="handleItemClick(item)"
        @mouseenter="handleMouseEnter($event, item)"
      >
        <i v-if="!!item.iconClass" class="ev-menu-li-prefix" :class="item.iconClass" />
        <span class="ev-menu-li-text">
          <slot v-if="item.slotKey" :name="item.slotKey" :item="item">
            {{ item.text }}
          </slot>
          <template v-else>
            {{ item.text }}
          </template>
        </span>
        <i v-if="item.children || item.isShowMenu" class="ev-menu-li-suffix ev-icon-arrow-right2" />
      </li>
    </ul>
    <template v-if="isExistChild">
      <component
        :is="comp"
        v-show="childrenItems.length && isShowChild"
        ref="childMenu"
        v-model:isShow="computedIsShow"
        :comp="comp"
        :items="childrenItems"
        :style="menuStyle"
      >
        <template v-for="(_, slotName) in $slots" :key="slotName" #[slotName]="slotProps">
          <slot :name="slotName" v-bind="slotProps" />
        </template>
      </component>
    </template>
  </div>
</template>

<script>
import { useMenuList } from './uses';
import Z_INDEX from '@/common/zIndex';

export default {
  name: 'EvMenuList',
  props: {
    isShow: {
      type: Boolean,
      default: false,
    },
    items: {
      type: Array,
      default: () => [],
      validator: (list) => {
        if (list.some((v) => v.children !== undefined && !Array.isArray(v.children))) {
          console.warn("[EVUI][ContextMenu] children attribute must be 'Array' type.");
          return false;
        } else if (list.some((v) => v.click !== undefined && typeof v.click !== 'function')) {
          console.warn("[EVUI][ContextMenu] click attribute must be 'Function' type.");
          return false;
        }
        return true;
      },
    },
    comp: {
      type: Object,
      default: () => {},
    },
  },
  emits: {
    'update:isShow': [Boolean],
  },
  setup() {
    const {
      isExistChild,
      computedIsShow,
      isShowChild,
      childMenu,
      menuStyle,
      childrenItems,

      handleItemClick,
      handleMouseEnter,
      hideAll,
    } = useMenuList();

    const popupStyle = { zIndex: Z_INDEX.POPUP };

    return {
      isExistChild,
      computedIsShow,
      isShowChild,
      childMenu,
      menuStyle,
      childrenItems,

      handleItemClick,
      handleMouseEnter,
      hideAll,
      popupStyle,
    };
  },
};
</script>

<style lang="scss">
@use '../../style/index.scss' as *;

.ev-menu-list {
  position: absolute;
  width: 0;
  height: 0;
  white-space: nowrap;
}

.ev-menu-ul {
  list-style: none;
  position: absolute;
  border: 1px solid #d0d0d0;
  background-color: #eeeeee;
  z-index: 800; // Z_INDEX.POPUP: above ev-window (max 749), below message box (901)
}

.ev-menu-li {
  height: 30px;
  line-height: 30px;
  padding: 2px 25px;
  i {
    height: 30px;
    line-height: 30px;
  }

  &:not(:last-child) {
    border-bottom: 1px dotted #d0d0d0;
  }

  &:hover {
    background-color: #ecf5ff;
    cursor: pointer;
  }

  &.disabled {
    color: #b2b2b2;
  }

  &.disabled:hover {
    cursor: not-allowed;
  }
}

.ev-menu-li-suffix {
  position: absolute;
  right: 3px;
}

.ev-menu-li-prefix {
  position: absolute;
  left: 3px;
}

.ev-menu-li-text {
  display: inline-block;
  padding-left: 20px;
}
</style>
