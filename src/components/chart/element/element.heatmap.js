import { merge } from 'lodash-es';
import { convertToPercent, truthy, truthyNumber, checkNullAndUndefined } from '@/common/utils';
import Util from '../helpers/helpers.util';
import { HEAT_MAP_OPTION } from '../helpers/helpers.constant';

class HeatMap {
  constructor(sId, opt, colorOpt, isHorizontal, isGradient) {
    const merged = merge({}, HEAT_MAP_OPTION, opt);

    Object.keys(merged).forEach((key) => {
      this[key] = merged[key];
    });

    this.isHorizontal = isHorizontal;
    this.isGradient = isGradient;
    this.createColorState(colorOpt);

    this.sId = sId;
    this.data = [];
    this.labels = {
      x: [],
      y: [],
    };
    this.valueOpt = {};
    this.size = {
      w: 0,
      h: 0,
    };
    this.type = 'heatMap';

    this.currentLabelInfo = {
      x: {
        steps: 0,
        min: 0,
        max: 0,
      },
      y: {
        steps: 0,
        min: 0,
        max: 0,
      },
    };
  }

  /**
   * create series color axis
   * @param colorOpt
   * @returns {*[]}
   */
  createColorState(colorOpt) {
    const colorState = [];
    const { min, max, rangeCount, colorsByRange, error, stroke } = colorOpt;

    // '#rrggbb', 'rgb(r, g, b)' and 'rgba(r, g, b, a)' all become "r,g,b".
    const parseColor = (color) => {
      const value = String(color ?? '').trim();
      if (value.includes('#')) {
        return Util.hexToRgb(value) || '';
      }

      return value
        .replace(/^rgba?\(/i, '')
        .replace(/\)$/, '')
        .split(',')
        .slice(0, 3)
        .map((part) => String(parseFloat(part)).trim())
        .join(',');
    };

    const minColor = parseColor(min);
    const maxColor = parseColor(max);

    const [minR, minG, minB] = minColor.split(',').map(Number);
    const [maxR, maxG, maxB] = maxColor.split(',').map(Number);

    if (this.isGradient) {
      colorState.push({
        minColor: { minR, minG, minB },
        maxColor: { maxR, maxG, maxB },
        rangeCount,
        start: 0,
        end: 100,
        selectedValue: null,
      });
    } else if (colorsByRange.length) {
      colorsByRange.forEach(({ color, label }, ix) => {
        colorState.push({
          id: `color#${ix}`,
          color,
          label,
          state: 'normal',
          show: true,
        });
      });
    } else {
      const divisor = rangeCount - 1;
      const unitR = divisor > 0 ? Math.floor((minR - maxR) / divisor) : 0;
      const unitG = divisor > 0 ? Math.floor((minG - maxG) / divisor) : 0;
      const unitB = divisor > 0 ? Math.floor((minB - maxB) / divisor) : 0;

      for (let ix = 0; ix < rangeCount; ix++) {
        const r = minR - unitR * ix;
        const g = minG - unitG * ix;
        const b = minB - unitB * ix;

        colorState.push({
          id: `color#${ix}`,
          color: `rgb(${r},${g},${b})`,
          state: 'normal',
          show: true,
        });
      }
    }

    this.colorState = colorState;
    this.errorColor = error;
    this.stroke = stroke;
  }

  getColorForGradient(value) {
    const { minColor, maxColor } = this.colorState[0];

    const { minR, minG, minB } = minColor;
    const { maxR, maxG, maxB } = maxColor;

    const r = +minR - Math.floor(((minR - maxR) * value) / 100);
    const g = +minG - Math.floor(((minG - maxG) * value) / 100);
    const b = +minB - Math.floor(((minB - maxB) * value) / 100);

    return `rgb(${r},${g},${b})`;
  }

  getColorIndexByValue(value) {
    const { existError, min, interval, decimalPoint } = this.valueOpt;
    const maxIndex = this.colorState.length - 1;
    if (existError && value < 0) {
      return maxIndex;
    }

    const colorIndex = Math.floor(+(value - min).toFixed(decimalPoint) / interval);

    if (colorIndex >= maxIndex) {
      return existError ? maxIndex - 1 : maxIndex;
    }

    return colorIndex;
  }

  getItemInfo(value) {
    const { min, max } = this.valueOpt;
    const itemInfo = {
      show: false,
      opacity: 1,
      dataColor: null,
      id: null,
      isHighlight: null,
    };
    if (this.isGradient) {
      const ratio = convertToPercent(value - min, max - min);
      const { start, end, selectedValue } = this.colorState[0];
      if (value < 0 || (start <= ratio && ratio <= end)) {
        itemInfo.show = true;
        itemInfo.isHighlight =
          selectedValue !== null &&
          Math.floor(value) === Math.floor(min + (max - min) * (selectedValue / 100));
        itemInfo.dataColor = value < 0 ? this.errorColor : this.getColorForGradient(ratio);
      }
    } else {
      const colorIndex = this.getColorIndexByValue(value);
      const { show, state, color, id } = this.colorState[colorIndex];
      itemInfo.show = show;
      itemInfo.opacity = state === 'downplay' ? 0.1 : 1;
      itemInfo.dataColor = value < 0 ? this.errorColor : color;
      itemInfo.id = id;
    }
    return itemInfo;
  }

  drawItem(ctx, x, y, w, h, borderOpt) {
    ctx.beginPath();

    if (w < 0 || h < 0) {
      return;
    }

    if (borderOpt.show) {
      const { radius } = borderOpt;
      if (radius > 0) {
        const minSize = Math.min(w, h);
        let r = radius;
        if (r > minSize / 2) {
          r = Math.floor(minSize / 2);
        }
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.stroke();
        ctx.fill();
      } else {
        ctx.strokeRect(x, y, w, h);
        ctx.fillRect(x, y, w, h);
      }
    } else {
      const aliasPixel = Util.aliasPixel(1);
      ctx.fillRect(x, y - aliasPixel, w + aliasPixel, h + aliasPixel);
    }
    ctx.closePath();
  }

  calculateXY(dir, value, startPoint, minMax) {
    let point = null;

    if (this.labels[dir] && this.labels[dir].length) {
      let index = this.labels[dir].findIndex((label) => label === value);

      if (index === -1) {
        index = this.labels[dir].findIndex((label) => +label === +value);
      }

      const { minIndex, maxIndex, graphMin, graphMax } = minMax;
      if (truthyNumber(maxIndex) && index > maxIndex) {
        return null;
      }

      if (truthyNumber(minIndex) && index < minIndex) {
        return null;
      }

      if (checkNullAndUndefined(minIndex) && checkNullAndUndefined(maxIndex)) {
        if (value < graphMin || value > graphMax) {
          return null;
        }
      }

      const startIndex = minIndex ?? this.labels[dir].findIndex((label) => +label === +graphMin);

      if (index > -1) {
        index -= startIndex > -1 ? startIndex : 0;
        point =
          dir === 'x' ? startPoint + this.size.w * index : startPoint - this.size.h * (index + 1);
      }
    }

    return point;
  }

  /**
   * Compute pixel geometry (xp/yp/w/h) for each cell and store it on the main model.
   * 기하 계산만 수행한다(canvas 그리기 없음). border(stroke/selectItem) 두께에 따른 좌표 보정까지
   * draw와 동일하게 반영해 hit-test가 동일한 item.xp/yp/w/h를 소비하도록 한다. dataColor/cId도
   * 함께 채운다(findGraphData가 소비). 좌표 의미·반올림·null/show 처리는 draw와 동일해야 한다.
   * @param {object} param
   * @returns {undefined}
   */
  computeGeometry(param) {
    if (!this.show) {
      return;
    }

    const { chartRect, labelOffset, selectItem, axesSteps } = param;

    const xArea = chartRect.chartWidth - (labelOffset.left + labelOffset.right);
    const yArea = chartRect.chartHeight - (labelOffset.top + labelOffset.bottom);

    const xsp = chartRect.x1 + labelOffset.left;
    const ysp = chartRect.y2 - labelOffset.bottom;

    const minmaxX = axesSteps.x[this.xAxisIndex];
    const minmaxY = axesSteps.y[this.yAxisIndex];

    this.size.w = xArea / minmaxX.oriSteps;
    this.size.h = yArea / minmaxY.oriSteps;

    this.currentLabelInfo = {
      x: { steps: minmaxX.oriSteps, min: minmaxX.graphMin, max: minmaxX.graphMax },
      y: { steps: minmaxY.oriSteps, min: minmaxY.graphMin, max: minmaxY.graphMax },
    };

    this.data.forEach((item, index) => {
      const axisLineWidth = 1;

      let xp = this.calculateXY('x', item.x, xsp, minmaxX);
      let yp = this.calculateXY('y', item.y, ysp, minmaxY);
      let w = this.size.w;
      let h = this.size.h;

      const value = item.o;

      if (xp !== null && yp !== null && value !== null && value !== undefined) {
        const { show, dataColor, id } = this.getItemInfo(value);

        if (!item.dataColor) {
          item.dataColor = dataColor;
        }
        item.cId = id;

        if (show) {
          let borderOpt = this.stroke;
          const selectItemOption = selectItem?.option;
          const useSelectItem = selectItemOption?.use && selectItemOption?.showBorder;
          const isHit = index === selectItem?.selected?.dataIndex;
          if (useSelectItem && isHit) {
            borderOpt = {
              show: selectItemOption?.showBorder,
              ...selectItemOption?.borderStyle,
            };
          }

          if (borderOpt.show && borderOpt.lineWidth > 0) {
            const { lineWidth } = borderOpt;
            const totalStrokeWidth = lineWidth * 2;
            const isBorderDrawable =
              totalStrokeWidth < Math.floor(w) && totalStrokeWidth < Math.floor(h);

            if (isBorderDrawable) {
              xp += lineWidth;
              yp += lineWidth;
              w -= totalStrokeWidth;
              h -= totalStrokeWidth;
            }
          }

          xp += axisLineWidth;

          item.xp = xp;
          item.yp = yp;
          item.w = w;
          item.h = h;
        }
      }
    });
  }

  draw(param) {
    if (!this.show) {
      return;
    }

    // 기하(xp/yp/w/h)는 기하 패스가 채운다. 아래 래스터 패스는 mutate하지 않는다.
    this.computeGeometry(param);

    const {
      ctx,
      chartRect,
      labelOffset,
      selectLabel,
      legendHitInfo,
      selectItem,
      axesSteps,
    } = param;

    const xArea = chartRect.chartWidth - (labelOffset.left + labelOffset.right);
    const yArea = chartRect.chartHeight - (labelOffset.top + labelOffset.bottom);

    const xsp = chartRect.x1 + labelOffset.left;
    const ysp = chartRect.y2 - labelOffset.bottom;

    const minmaxX = axesSteps.x[this.xAxisIndex];
    const minmaxY = axesSteps.y[this.yAxisIndex];

    this.size.w = xArea / minmaxX.oriSteps;
    this.size.h = yArea / minmaxY.oriSteps;

    this.currentLabelInfo = {
      x: {
        steps: minmaxX.oriSteps,
        min: minmaxX.graphMin,
        max: minmaxX.graphMax,
      },
      y: {
        steps: minmaxY.oriSteps,
        min: minmaxY.graphMin,
        max: minmaxY.graphMax,
      },
    };

    const getOpacity = (item, opacity, index) => {
      if (!legendHitInfo) {
        let isDownplay;
        const { option: selectedItemOpt, selected: selectedItem } = selectItem;

        const { option: selectedLabelOpt, selected: selectedLabel } = selectLabel;

        const isSelectedItem = truthy(selectedItem?.dataIndex) && selectedItem?.dataIndex > -1;
        const isSelectedLabel = selectedLabel?.label?.length > 0;
        if (isSelectedItem) {
          isDownplay = selectedItemOpt.useSeriesOpacity ? index !== selectedItem?.dataIndex : false;
        } else if (isSelectedLabel) {
          isDownplay = selectedLabelOpt.useSeriesOpacity
            ? !selectedLabel?.label?.includes(this.getItemLabel(selectLabel, item))
            : false;
        }

        return isDownplay ? 0.1 : opacity;
      }

      return opacity;
    };

    this.data.forEach((item, index) => {
      const axisLineWidth = 1;

      let xp = this.calculateXY('x', item.x, xsp, minmaxX);
      let yp = this.calculateXY('y', item.y, ysp, minmaxY);
      let w = this.size.w;
      let h = this.size.h;

      const value = item.o;

      if (xp !== null && yp !== null && value !== null && value !== undefined) {
        const { show, opacity, dataColor, id } = this.getItemInfo(value);

        let originalOpacity = opacity;
        if (opacity === 1 && Util.getColorStringType(item.dataColor) === 'RGBA') {
          originalOpacity = Util.getOpacity(item.dataColor);
        }

        const itemOpacity = getOpacity(item, originalOpacity, index);

        if (!item.dataColor) {
          item.dataColor = dataColor;
        }

        item.cId = id;
        ctx.save();

        if (show) {
          ctx.fillStyle = Util.colorStringToRgba(item.dataColor, itemOpacity);

          let borderOpt = this.stroke;
          const selectItemOption = selectItem?.option;
          const useSelectItem = selectItemOption?.use && selectItemOption?.showBorder;
          const isHit = index === selectItem?.selected?.dataIndex;
          if (useSelectItem && isHit) {
            borderOpt = {
              show: selectItemOption?.showBorder,
              ...selectItemOption?.borderStyle,
            };
          }

          let isBorderDrawable = false;

          if (borderOpt.show && borderOpt.lineWidth > 0) {
            const { color, lineWidth, opacity: borderOpacity } = borderOpt;

            const totalStrokeWidth = lineWidth * 2;

            isBorderDrawable = totalStrokeWidth < Math.floor(w) && totalStrokeWidth < Math.floor(h);

            ctx.strokeStyle = isBorderDrawable
              ? Util.colorStringToRgba(color, itemOpacity === 1 ? borderOpacity : itemOpacity)
              : undefined;

            // item 사이즈 보다 border 선 굵기가 큰 경우 lineWidth props 무시
            if (isBorderDrawable) {
              ctx.lineWidth = lineWidth;
              xp += lineWidth;
              yp += lineWidth;
              w -= totalStrokeWidth;
              h -= totalStrokeWidth;
            } else {
              ctx.lineWidth = 0;
            }
          }

          xp += axisLineWidth;

          // 기하(xp/yp/w/h)는 computeGeometry가 채운다. 래스터 패스는 로컬 좌표로 그리며 mutate하지 않는다.
          this.drawItem(ctx, xp, yp, w, h, { ...borderOpt, show: isBorderDrawable });
          ctx.restore();

          if (this.showValue.use) {
            this.drawValueLabels({
              context: ctx,
              data: item,
            });
          }
        }
      }
    });
  }

  /**
   * Draw gradient highlight to the overlay layer (래스터와 분리된 main 전용 interaction 즉답 경로).
   * 기하(item.xp/yp/w/h/cId/dataColor)는 computeGeometry가 main 모델에 채운 값을 읽는다.
   * draw(래스터, worker 후보)는 overlayCtx를 만지지 않는다.
   * @param param   { overlayCtx, chartRect, labelOffset, axesSteps }
   *
   * @returns {undefined}
   */
  drawOverlay(param) {
    if (!this.show) {
      return;
    }

    const { overlayCtx, chartRect, labelOffset, axesSteps } = param;

    if (!overlayCtx) {
      return;
    }

    const xsp = chartRect.x1 + labelOffset.left;
    const ysp = chartRect.y2 - labelOffset.bottom;

    const minmaxX = axesSteps.x[this.xAxisIndex];
    const minmaxY = axesSteps.y[this.yAxisIndex];

    this.data.forEach((item) => {
      const xp = this.calculateXY('x', item.x, xsp, minmaxX);
      const yp = this.calculateXY('y', item.y, ysp, minmaxY);
      const value = item.o;

      if (xp !== null && yp !== null && value !== null && value !== undefined) {
        const { show, isHighlight } = this.getItemInfo(value);
        if (show && isHighlight) {
          this.itemHighlight({ data: item }, overlayCtx);
        }
      }
    });
  }

  /**
   * Draw value label if series 'use' of showValue option is true
   *
   * @param context           canvas context
   * @param data              series value data (model.store.js addData return value)
   */
  drawValueLabels({ context, data }) {
    const { fontSize, textColor, align, formatter, decimalPoint } = this.showValue;
    const { xp: x, yp: y, w, h, o: value } = data;
    const ctx = context;

    ctx.save();
    ctx.beginPath();

    ctx.font = `normal normal normal ${fontSize}px Roboto`;
    ctx.fillStyle = textColor;
    ctx.lineWidth = 1;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align !== 'center' ? 'left' : 'center';

    let formattedTxt;
    if (formatter) {
      formattedTxt = formatter(value);
    }

    if (!formatter || typeof formattedTxt !== 'string') {
      formattedTxt = Util.labelSignFormat(value, decimalPoint);
    }

    const vw = Math.round(ctx.measureText(formattedTxt).width);
    const vh = fontSize;
    const centerX = x + w / 2;
    const centerY = y + h / 2;

    if (vw >= w || vh >= h || formattedTxt < 0) {
      return;
    }

    switch (align) {
      case 'top': {
        const xPos = centerX - vw / 2;
        const yPos = centerY - vh / 2;
        ctx.fillText(formattedTxt, xPos, yPos);
        break;
      }
      case 'right': {
        const xPos = x + w - vw;
        ctx.fillText(formattedTxt, xPos, centerY);
        break;
      }
      case 'bottom': {
        const xPos = centerX - vw / 2;
        const yPos = centerY + vh / 2;
        ctx.fillText(formattedTxt, xPos, yPos);
        break;
      }
      case 'left':
        ctx.fillText(formattedTxt, x, centerY);
        break;
      default: {
        const xPos = centerX - vw / 2;
        ctx.fillText(formattedTxt, xPos, centerY);
        break;
      }
    }

    ctx.restore();
  }

  /**
   * 자바스크립트 부동 소수점 오차 때문에 범위를 조정
   * @param {object} params - range information
   * @param {number} params.xp - start x position
   * @param {number} params.yp - start y position
   * @param {number} params.width - width
   * @param {number} params.height - height
   * @returns {object} adjusted range
   */
  getAdjustedBounds({ xp, yp, width, height }) {
    const PRECISION = 100;

    const adjustedWidth = Math.max(0, width);
    const adjustedHeight = Math.max(0, height);

    return {
      xsp: Math.floor(xp * PRECISION) / PRECISION,
      xep: Math.ceil((xp + adjustedWidth) * PRECISION) / PRECISION,
      ysp: Math.floor(yp * PRECISION) / PRECISION,
      yep: Math.ceil((yp + adjustedHeight) * PRECISION) / PRECISION,
    };
  }

  /**
   *Returns items in range
   * @param {object} params - range information
   * @param {number} params.xsp - start x position
   * @param {number} params.width - width
   * @param {number} params.ysp - start y position
   * @param {number} params.height - height
   * @returns {array} items in range
   */
  findItems(params) {
    const gdata = this.data;

    const { xsp, xep, ysp, yep } = this.getAdjustedBounds({
      xp: params.xsp,
      yp: params.ysp,
      width: params.width,
      height: params.height,
    });

    return gdata.filter(({ xp, yp, w, h }) => {
      const {
        xsp: x1,
        xep: x2,
        ysp: y1,
        yep: y2,
      } = this.getAdjustedBounds({
        xp,
        yp,
        width: w,
        height: h,
      });

      return x1 >= xsp && x2 <= xep && y1 >= ysp && y2 <= yep;
    });
  }

  /**
   * Draw item highlight
   * @param {object}   item       object for drawing series data
   * @param {object}   context    canvas context
   *
   * @returns {undefined}
   */
  itemHighlight(item, context) {
    const gdata = item.data;
    const ctx = context;
    const { stroke: strokeOpt, shadow: shadowOpt } = this.highlight;

    const x = gdata.xp;
    const y = gdata.yp;
    const w = gdata.w;
    const h = gdata.h;
    const cId = gdata.cId;

    let isShow;
    if (this.isGradient) {
      const { min, max } = this.valueOpt;
      const ratio = convertToPercent(gdata.o - min, max - min);
      const { start, end } = this.colorState[0];
      isShow = (start <= ratio && ratio <= end) || gdata.o === -1;
    } else {
      isShow = this.colorState.find(({ id }) => id === cId)?.show;
    }

    if (x === null || y === null || !isShow) {
      return;
    }

    ctx.save();

    const dataColor =
      Util.getColorStringType(gdata.dataColor) === 'RGBA'
        ? item.dataColor
        : Util.colorStringToRgba(gdata.dataColor, 1);

    ctx.fillStyle = dataColor;

    if (shadowOpt.use) {
      ctx.shadowOffsetX = shadowOpt.offsetX;
      ctx.shadowOffsetY = shadowOpt.offsetY;
      ctx.shadowBlur = shadowOpt.blur;
      ctx.shadowColor = shadowOpt.color;
    }

    const borderOpt = {
      color: '',
      lineWidth: 1,
      opacity: 1,
      radius: 0,
      show: true,
    };

    if (strokeOpt.use) {
      const { color, width, radius } = strokeOpt;
      borderOpt.show = true;
      borderOpt.radius = radius;

      ctx.lineWidth = width;
      borderOpt.lineWidth = width;

      ctx.strokeStyle = color || dataColor;
      borderOpt.color = color || dataColor;
    } else {
      borderOpt.show = false;
      ctx.strokeStyle = dataColor;
      borderOpt.color = dataColor;
    }

    this.drawItem(ctx, x - 0.5, y - 0.5, w + 1, h + 1, borderOpt);

    ctx.restore();

    if (this.showValue.use) {
      this.drawValueLabels({
        context: ctx,
        data: gdata,
      });
    }
  }

  /**
   * Find graph item for tooltip
   * @param {array}  offset       mouse position
   *
   * @returns {object} graph item
   */
  findGraphData(offset) {
    const xp = offset[0];
    const yp = offset[1];
    const item = {
      data: null,
      hit: false,
      color: null,
      dataColor: null,
      name: null,
    };
    const gdata = this.data;

    const itemIndex = gdata.findIndex((data) => {
      const { xp: x, yp: y, w: wSize, h: hSize } = data;

      return x <= xp && xp <= x + wSize && y <= yp && yp <= y + hSize;
    });

    if (itemIndex > -1) {
      const foundItem = gdata[itemIndex];
      item.data = foundItem;
      item.color = foundItem.dataColor;
      item.dataColor = foundItem.dataColor;
      item.index = itemIndex;
      item.hit = true;
    }

    return item;
  }

  findBlockRange({ xcp, xep, ycp, yep, range }) {
    const labels = this.labels;
    const axesLineWidth = 1;

    const blockRange = {
      xsp: Math.min(xcp, xep),
      ysp: Math.min(ycp, yep),
      width: Math.ceil(Math.abs(xep - xcp)),
      height: Math.ceil(Math.abs(yep - ycp)),
    };

    if (labels.x.length && labels.y.length) {
      const labelXCount = this.currentLabelInfo.x.steps || labels.x.length;
      const labelYCount = this.currentLabelInfo.y.steps || labels.y.length;

      const { x1, x2, y1, y2 } = range;
      const gapX = (x2 - x1) / labelXCount;
      const gapY = (y2 - y1) / labelYCount;

      const point = {
        xsp: xcp,
        xep,
        ysp: ycp,
        yep,
      };

      const setPoint = (dir, target, key) => {
        let itemPoint;
        let gap;
        let startPoint;

        if (dir === 'x') {
          gap = gapX;
          startPoint = x1 + axesLineWidth;
        } else {
          gap = gapY;
          startPoint = y1;
        }

        const findItem = labels[dir].findIndex((item, index) => {
          itemPoint = startPoint + gap * index;
          return itemPoint <= target && target <= itemPoint + gap;
        });

        if (findItem > -1) {
          point[key] = ['xsp', 'ysp'].includes(key) ? itemPoint : itemPoint + gap;
        } else if (target < startPoint) {
          point[key] = startPoint;
        }
      };

      setPoint('x', Math.min(xcp, xep), 'xsp');
      setPoint('x', Math.max(xcp, xep), 'xep');
      setPoint('y', Math.min(ycp, yep), 'ysp');
      setPoint('y', Math.max(ycp, yep), 'yep');

      blockRange.xsp = Math.min(point.xsp, point.xep);
      blockRange.ysp = Math.min(point.ysp, point.yep);
      blockRange.width = Math.abs(point.xep - point.xsp);
      blockRange.height = Math.abs(point.yep - point.ysp);
    }

    return blockRange;
  }

  getFilteredLabel(labels, count, min, max) {
    return labels.length !== count
      ? labels.filter((label) => min <= label && label <= max)
      : labels;
  }

  findSelectionRange(rangeInfo) {
    const { xsp, ysp, width, height, range } = rangeInfo;

    let selectionRange = null;

    const { x1, x2, y1, y2 } = range;
    const { x: labelX, y: labelY } = this.labels;

    if (labelX.length && labelY.length) {
      const {
        x: { steps: xCurrentCount, min: xMin, max: xMax },
        y: { steps: yCurrentCount, min: yMin, max: yMax },
      } = this.currentLabelInfo;

      const labelXCount = xCurrentCount || labelX.length;
      const labelYCount = yCurrentCount || labelY.length;
      const gapX = (x2 - x1) / labelXCount;
      const gapY = (y2 - y1) / labelYCount;

      const xep = xsp + width;
      const yep = ysp + height;

      const xIndex = {
        min: Math.floor((xsp - x1) / gapX),
        max: Math.floor((xep - x1 - gapX) / gapX),
      };

      const lastIndexY = labelYCount - 1;
      const yIndex = {
        min: lastIndexY - Math.round((yep - y1 - gapY) / gapY),
        max: lastIndexY - Math.round((ysp - y1) / gapY),
      };

      const filteredLabelX = this.getFilteredLabel(labelX, labelXCount, xMin, xMax);
      const filteredLabelY = this.getFilteredLabel(labelY, labelYCount, yMin, yMax);

      selectionRange = {
        xMin: filteredLabelX[xIndex.min],
        xMax: filteredLabelX[xIndex.max],
        yMin: filteredLabelY[yIndex.min],
        yMax: filteredLabelY[yIndex.max],
      };
    }

    return selectionRange;
  }

  getItemLabel(selectLabel, item) {
    const { option: selectedLabelOpt, selected: selectedLabel } = selectLabel;

    let targetLabel = this.isHorizontal ? item.y : item.x;
    if (selectedLabelOpt?.useBothAxis && selectedLabel?.targetAxis) {
      targetLabel = selectedLabel?.targetAxis === 'yAxis' ? item.y : item.x;
    }

    return targetLabel;
  }
}

export default HeatMap;
