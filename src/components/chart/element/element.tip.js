import dayjs from 'dayjs';
import { numberWithComma } from '@/common/utils';
import Canvas from '../helpers/helpers.canvas';
import { truthyNumber } from '../../../common/utils';

const modules = {
  /**
   * Draw TextTip with tip's locationInfo
   * @param {object} [tipLocationInfo=undefined]   tip location information
   * @param {CanvasRenderingContext2D} [ctx=this.bufferCtx]  그릴 ctx. worker 경로는 series bitmap 위에
   *   합성하려고 displayCtx 를 넘긴다(기본은 main buffer).
   *
   * @returns {undefined}
   */
  drawTips(tipLocationInfo, ctx = this.bufferCtx) {
    const opt = this.options;
    let tooltipValueFormatter = null;
    const isHorizontal = !!opt.horizontal;
    const maxTipOpt = opt.maxTip;
    const selTipOpt = opt.selectItem;
    const labelTipOpt = opt.selectLabel;
    let maxArgs;
    let isExistSelectedLabel;

    if (typeof opt.tooltip?.formatter === 'function') {
      tooltipValueFormatter = opt.tooltip?.formatter;
    } else if (typeof opt.tooltip?.formatter?.value === 'function') {
      tooltipValueFormatter = opt.tooltip?.formatter?.value;
    }

    if (labelTipOpt.use && labelTipOpt.showTip) {
      isExistSelectedLabel =
        opt.type === 'heatMap' ? this.drawLabelTipForHeatMap(ctx) : this.drawTipForSelectedLabel(ctx);
    }

    const executeDrawIndicator = (tipOpt) => {
      tipLocationInfo.forEach((tipInfo) => {
        if (tipInfo) {
          const seriesInfo = this.seriesList[tipInfo?.sId];

          if (!seriesInfo?.show) {
            return;
          }

          const selArgs = this.calculateTipInfo(seriesInfo, 'sel', tipInfo);

          // dp 가 null 이면 그릴 위치가 axis range 밖 — drawTextTip 이 null 을 0 으로 강제 변환해
          // 좌상단에 가짜 tip 을 그려버리는 회귀를 막는다.
          if (selArgs && selArgs.dp !== null) {
            let isSamePos = false;

            if (maxTipOpt.use && maxArgs?.dp === selArgs.dp) {
              isSamePos = true;
            }

            if (tipOpt.showTextTip || tipOpt.showTip) {
              if (tipOpt.tipText === 'label') {
                const axisOpt = isHorizontal ? opt.axesY[0] : opt.axesX[0];
                const label = selArgs.label;
                selArgs.text =
                  axisOpt.type === 'time' ? dayjs(label).format(axisOpt.timeFormat) : label;
              } else {
                selArgs.text = numberWithComma(selArgs.value);
              }

              this.drawTextTip({
                opt: tipOpt,
                tipType: 'sel',
                seriesOpt: seriesInfo,
                isSamePos,
                ctx,
                ...selArgs,
              });
            }

            if (tipOpt.showIndicator) {
              this.drawFixedIndicator({ opt: tipOpt, seriesOpt: seriesInfo, ctx, ...selArgs });
            }
          }

          if (tipInfo && tipInfo?.label && tipInfo?.label === 0) {
            this.lastHitInfo = tipInfo;
          }
        }
      });
    };

    if (tipLocationInfo && !isExistSelectedLabel) {
      if (selTipOpt.use) {
        executeDrawIndicator(selTipOpt);
      } else if (labelTipOpt.use && opt.type === 'line') {
        executeDrawIndicator(labelTipOpt);
      }
    }

    if (maxTipOpt.use && !isExistSelectedLabel) {
      // step/time-category 축은 range 없이도 minIndex=0, maxIndex=last를 채우므로 숫자 여부로는
      // 클리핑을 판별 못 한다. 빈 윈도우=미표시, 부분 클리핑=윈도우 재계산, 전체=전역 캐시.
      const axesSteps = isHorizontal ? this.axesSteps.y[0] : this.axesSteps.x[0];
      const minIndex = axesSteps?.minIndex;
      const maxIndex = axesSteps?.maxIndex;
      const labelCount = (isHorizontal ? this.axesY[0] : this.axesX[0])?.labels?.length;
      const fullLast = Number.isFinite(labelCount) ? labelCount - 1 : maxIndex;
      const hasWindow = Number.isFinite(minIndex) && Number.isFinite(maxIndex);
      const isEmptyWindow = hasWindow && maxIndex < minIndex;
      const isClippingWindow = hasWindow && (minIndex > 0 || maxIndex < fullLast);

      let maxSID;
      let windowMax = null;
      if (isEmptyWindow) {
        maxSID = undefined;
      } else if (isClippingWindow) {
        windowMax = this.getVisibleWindowMaxSeries(minIndex, maxIndex);
        maxSID = windowMax?.sId;
      } else {
        maxSID = this.minMax[isHorizontal ? 'x' : 'y'][0].maxSID;
      }

      const seriesInfo = maxSID ? this.seriesList[maxSID] : null;
      if (seriesInfo) {
        maxArgs = this.calculateTipInfo(seriesInfo, 'max', windowMax);

      // dp 가 null 이면 max 데이터가 axis range 밖이라는 신호. drawTextTip 이 null 을 0 으로
      // 강제 변환해 maxTip 이 좌상단에 찍히는 회귀를 막는다.
      if (maxTipOpt.use && maxArgs && maxArgs.dp !== null) {
        if (tooltipValueFormatter) {
          maxArgs.text = tooltipValueFormatter({
            seriesId: seriesInfo.sId,
            x: isHorizontal ? maxArgs.value : undefined,
            y: !isHorizontal ? maxArgs.value : undefined,
          });
        } else {
          maxArgs.text = numberWithComma(maxArgs.value);
        }
        this.drawTextTip({ opt: maxTipOpt, tipType: 'max', seriesOpt: seriesInfo, ctx, ...maxArgs });

          if (maxTipOpt.showIndicator) {
            this.drawFixedIndicator({ opt: maxTipOpt, seriesOpt: seriesInfo, ctx, ...maxArgs });
          }
        }
      }
    }
  },

  /**
   * Calculate tip size and contents
   * @param {object} series     series information (max series or selected series)
   * @param {string} tipType    tip type
   * [sel = user select series, label = user select label, max = max value]
   * @param {object} hitInfo    mouse hit information
   *
   * @returns {object} size and tip contents
   */
  calculateTipInfo(series, tipType, hitInfo) {
    if (!series) {
      return false;
    }

    const isHorizontal = !!this.options.horizontal;
    const lastTip = this.lastTip;
    const chartRect = this.chartRect;
    const labelOffset = this.labelOffset;
    const graphPos = {
      x1: chartRect.x1 + labelOffset.left,
      x2: chartRect.x2 - labelOffset.right,
      y1: chartRect.y1 + labelOffset.top,
      y2: chartRect.y2 - labelOffset.bottom,
    };

    const yArea = chartRect.chartHeight - (labelOffset.top + labelOffset.bottom);
    const xArea = chartRect.chartWidth - (labelOffset.left + labelOffset.right);

    const graphX = this.axesSteps.x[series.xAxisIndex];
    const graphY = this.axesSteps.y[series.yAxisIndex];

    const xsp = graphPos.x1;
    const xep = graphPos.x2;
    const ysp = graphPos.y2;

    const { type, size } = series;
    const { maxDomain, maxDomainIndex } = series.minMax;

    if (maxDomain === null || maxDomainIndex < 0) {
      return false;
    }

    // tipType === 'max' + hitInfo: drawTips에서 미리 산출한 가시 윈도우 max override.
    // 일반 'max' 경로는 series.minMax(전역 캐시)를 그대로 사용.
    // bar는 인덱스로, line/scatter는 도메인 값으로 위치를 잡으므로(maxDomainIndex/maxDomain
    // 비대칭과 동일) override의 ldata도 타입에 맞춰 고른다.
    const overrideLdata = type === 'bar' ? hitInfo?.index : hitInfo?.domain;
    const hasMaxOverride = tipType === 'max' && hitInfo
      && Number.isFinite(overrideLdata) && Number.isFinite(hitInfo.value);

    let ldata;
    if (hasMaxOverride) {
      ldata = overrideLdata;
    } else {
      ldata = type === 'bar' ? maxDomainIndex : maxDomain;
    }

    if (tipType === 'sel') {
      if (hitInfo && hitInfo.label !== null) {
        lastTip.pos = type === 'bar' ? hitInfo.dataIndex : hitInfo.label;
        ldata = lastTip.pos;
      } else if (lastTip.pos !== null) {
        ldata = lastTip.pos;
      }
    }

    let value;
    if (hasMaxOverride) {
      value = hitInfo.value;
    } else {
      value = isHorizontal ? series.minMax.maxX : series.minMax.maxY;
    }
    let label;
    if (tipType === 'sel') {
      if (hitInfo && hitInfo.label !== null) {
        // value=null 라벨 클릭에서도 label 자체는 hitInfo 우선. value 만 별도 fallback.
        label = hitInfo.label;
        if (hitInfo.value !== null) {
          value = hitInfo.useStack ? hitInfo.acc : hitInfo.value;
          lastTip.value = value;
        } else if (lastTip.value !== null) {
          value = lastTip.value;
        }
        lastTip.label = label;
      } else if (lastTip.value !== null) {
        value = lastTip.value;
        label = lastTip.label;
      } else if (lastTip.pos !== null) {
        // line/scatter 는 getItemByLabel 이 미정의(dead code) — typeof 가드.
        const fnName = type === 'bar' ? 'getItemByLabelIndex' : 'getItemByLabel';
        if (typeof this[fnName] === 'function') {
          const item = this[fnName](lastTip.pos);
          value = item.useStack ? item.acc : item.value;
          label = item.label;
          lastTip.value = value;
          lastTip.label = label;
        }
      }
    }

    // 값 축(horizontal: X, vertical: Y) max 를 초과하는데 displayOverflow 가 꺼져 있으면
    // 해당 데이터(포인트/막대)는 숨겨지므로 maxTip/sel tip 도 그리지 않는다.
    // displayOverflow 가 켜져 있으면 fall-through → 기존 gp clamp 로 경계 위치에 tip 표시.
    const valueAxisMax = isHorizontal ? graphX.graphMax : graphY.graphMax;
    if (
      (tipType === 'max' || tipType === 'sel') &&
      value > valueAxisMax &&
      !this.options.displayOverflow
    ) {
      return false;
    }

    let cp;
    let halfBarSize;
    let dp;

    if (type === 'bar') {
      // axis range와 scrollbar 를 모두 반영한 가시 인덱스 window(step/timeCategory scale)를
      // 우선한다. time 축의 scrollbar.range 는 라벨 인덱스가 아니라 타임스탬프라서
      // scrollbar.range 를 ldata(인덱스)와 비교하면 항상 범위 밖이 된다.
      const dirSteps = isHorizontal ? graphY : graphX;
      const { minIndex, maxIndex } = dirSteps ?? {};
      if (Number.isFinite(minIndex) && Number.isFinite(maxIndex)) {
        if (ldata >= minIndex && ldata <= maxIndex) {
          ldata -= minIndex;
        } else {
          return false;
        }
      } else {
        const scrollbarOpt = isHorizontal ? this.scrollbar.y : this.scrollbar.x;
        if (scrollbarOpt?.use) {
          const [min, max] = scrollbarOpt?.range ?? [];
          if (ldata >= min && ldata <= max) {
            ldata -= min ?? 0;
          } else {
            return false;
          }
        }
      }

      if (isHorizontal) {
        halfBarSize = Math.round(size.h / 2);
        cp = ysp - size.cat * ldata - size.cPad;
        dp = cp - (size.bar * size.ix - (size.h + size.bPad)) - halfBarSize;
      } else {
        halfBarSize = Math.round(size.w / 2);
        cp = xsp + size.cat * ldata + size.cPad;
        dp = cp + (size.bar * size.ix - (size.w + size.bPad)) + halfBarSize;
      }
    } else if (type === 'line') {
      dp = Canvas.calculateX(
        ldata,
        graphX.graphMin,
        graphX.graphMax,
        xArea - size.comboOffset,
        xsp + size.comboOffset / 2,
      );
    } else if (type === 'scatter') {
      dp = Canvas.calculateX(ldata, graphX.graphMin, graphX.graphMax, xArea, xsp);
    }

    const sizeObj = { xArea, yArea, graphX, graphY, xsp, xep, ysp };
    const dataObj = { dp, value, label, type };

    return { ...sizeObj, ...dataObj };
  },
  drawFixedIndicator(param) {
    const isHorizontal = !!this.options.horizontal;
    const ctx = param.ctx ?? this.bufferCtx;
    const { graphX, graphY, xArea, yArea, xsp, ysp, dp, type, value, opt, seriesOpt } = param;
    let offset = 0;

    if (type === 'line') {
      offset += 3;
    } else if (type === 'scatter') {
      offset += seriesOpt?.pointSize ?? 0;
    }

    let gp;

    if (opt.fixedPosTop) {
      if (isHorizontal) {
        gp = Canvas.calculateX(graphX.graphMax, graphX.graphMin, graphX.graphMax, xArea, xsp);
      } else {
        gp = Canvas.calculateY(graphY.graphMax, graphY.graphMin, graphY.graphMax, yArea, ysp);
        gp -= offset;
      }
    } else if (isHorizontal) {
      const _value = Math.min(Math.max(value, graphX.graphMin), graphX.graphMax);
      gp = Canvas.calculateX(_value, graphX.graphMin, graphX.graphMax, xArea, xsp);
    } else {
      const _value = Math.min(Math.max(value, graphY.graphMin), graphY.graphMax);
      gp = Canvas.calculateY(_value, graphY.graphMin, graphY.graphMax, yArea, ysp);
      gp -= offset;
    }

    if (dp === null) {
      return;
    }

    ctx.beginPath();
    ctx.save();
    ctx.strokeStyle = opt.indicatorColor;
    ctx.lineWidth = 2;

    if (isHorizontal) {
      ctx.moveTo(xsp, dp);
      ctx.lineTo(gp, dp);
    } else {
      ctx.moveTo(dp, ysp);
      ctx.lineTo(dp, gp);
    }

    ctx.stroke();
    ctx.restore();
    ctx.closePath();
  },

  /**
   * Draw Selected Label Tip
   * none Text
   * @returns {boolean} Whether drew at least one tip
   */
  drawTipForSelectedLabel(ctx = this.bufferCtx) {
    const opt = this.options;
    const isHorizontal = !!opt.horizontal;
    const labelTipOpt = opt.selectLabel;
    const { dataIndex, data, label } = this.defaultSelectInfo;
    let drawTip = false;

    if (dataIndex.length) {
      drawTip = true;

      const chartRect = this.chartRect;
      const labelOffset = this.labelOffset;
      const aPos = {
        x1: chartRect.x1 + labelOffset.left,
        x2: chartRect.x2 - labelOffset.right,
        y1: chartRect.y1 + labelOffset.top,
        y2: chartRect.y2 - labelOffset.bottom,
      };
      const labelAxes = isHorizontal ? this.axesY[0] : this.axesX[0];
      const valueAxes = isHorizontal ? this.axesX[0] : this.axesY[0];
      const valueAxesSteps = isHorizontal ? this.axesSteps.x[0] : this.axesSteps.y[0];
      const valuePositionCalcFunction = isHorizontal ? Canvas.calculateX : Canvas.calculateY;
      const labelPositionCalcFunction = isHorizontal ? Canvas.calculateY : Canvas.calculateX;
      const scrollbarOpt = isHorizontal ? this.scrollbar.y : this.scrollbar.x;

      const chartWidth = chartRect.chartWidth - (labelOffset.left + labelOffset.right);
      const chartHeight = chartRect.chartHeight - (labelOffset.top + labelOffset.bottom);
      const valueSpace = isHorizontal ? chartWidth : chartHeight;
      const valueStartPoint = aPos[valueAxes.units.rectStart];
      let offset = this.options.type === 'bar' ? 4 : 6;
      offset *= isHorizontal ? 1 : -1;

      const seriesList = Object.keys(this.seriesList ?? {});
      const visibleSeries = seriesList.filter((sId) => this.seriesList[sId].show);
      const isExistGrp = seriesList.some(
        (sId) => this.seriesList[sId].isExistGrp && !this.seriesList[sId].isOverlapping,
      );
      const groups = this.data.groups?.[0] ?? [];

      let labelPos;
      let dataPos;
      let value;
      let labelStartPoint;
      let labelEndPoint;
      let labelGap;
      let graphX;
      let lineSeries;
      let sizeObj;
      let startIndex = 0;
      let endIndex = labelAxes.labels?.length;

      if (labelAxes.labels) {
        let labelCount = labelAxes.labels.length;
        // axis range와 scrollbar 를 모두 반영한 가시 인덱스 window(step/timeCategory scale).
        const stepInfo = isHorizontal ? this.axesSteps.y[0] : this.axesSteps.x[0];
        if (
          Number.isFinite(stepInfo?.minIndex)
          && Number.isFinite(stepInfo?.maxIndex)
          && stepInfo.minIndex <= stepInfo.maxIndex
        ) {
          startIndex = stepInfo.minIndex;
          endIndex = stepInfo.maxIndex;
          labelCount = endIndex - startIndex + 1;
        } else if (scrollbarOpt?.use) {
          const { range, interval, type } = scrollbarOpt;
          const [min, max] = range ?? [];
          if (truthyNumber(min) && truthyNumber(max)) {
            labelCount = Math.floor((+max - +min) / interval) + 1;
            startIndex = type === 'step' ? min : labelAxes.labels.findIndex((v) => v === +min);
            endIndex = type === 'step' ? max : labelAxes.labels.findIndex((v) => v === +max);
          }
        }

        labelStartPoint = aPos[labelAxes.units.rectStart];
        labelEndPoint = aPos[labelAxes.units.rectEnd];
        labelGap = (labelEndPoint - labelStartPoint) / labelCount;
      } else {
        graphX = this.axesSteps.x[0];
        lineSeries = seriesList.find((sId) => this.seriesList[sId]?.type === 'line');
        sizeObj = this.seriesList[lineSeries].size;
      }

      data.forEach((selectedData, i) => {
        value = valueAxesSteps.graphMax;

        if (!labelTipOpt.fixedPosTop) {
          if (isExistGrp) {
            const positiveSum = visibleSeries?.reduce(
              (ac, sId) =>
                groups.includes(sId) && (selectedData[sId]?.value ?? selectedData[sId]) > 0
                  ? ac + (selectedData[sId]?.value ?? selectedData[sId])
                  : ac,
              0,
            );

            const nonGroupValues =
              visibleSeries
                ?.filter((sId) => !groups.includes(sId))
                ?.map((sId) => selectedData[sId]?.value ?? selectedData[sId]) ?? [];

            const maxNonGroupValue =
              nonGroupValues?.length > 0
                ? nonGroupValues.reduce((max, val) => Math.max(max, val ?? -Infinity), -Infinity)
                : -Infinity;

            value =
              positiveSum > 0
                ? Math.max(maxNonGroupValue, positiveSum)
                : Math.max(maxNonGroupValue, 0);
          } else if (visibleSeries.length) {
            const visibleValue = visibleSeries.map(
              (sId) => selectedData[sId]?.value ?? selectedData[sId],
            );

            const maxValue =
              visibleValue.length > 0
                ? visibleValue.reduce((max, val) => Math.max(max, val ?? -Infinity), -Infinity)
                : -Infinity;

            value = maxValue > 0 || this.options.type !== 'bar' ? maxValue : 0;
          }
        }

        if (labelAxes.labels) {
          if (dataIndex[i] < startIndex || dataIndex[i] > endIndex) {
            return;
          }

          const labelIndex = dataIndex[i] - startIndex;
          const labelCenter = Math.round(labelStartPoint + labelGap * labelIndex);
          labelPos = labelCenter + labelGap / 2;
        } else {
          labelPos = labelPositionCalcFunction(
            label[i],
            graphX.graphMin,
            graphX.graphMax,
            chartWidth - sizeObj.comboOffset,
            aPos.x1 + sizeObj.comboOffset / 2,
          );
        }

        dataPos =
          valuePositionCalcFunction(
            value,
            valueAxesSteps.graphMin,
            valueAxesSteps.graphMax,
            valueSpace,
            valueStartPoint,
          ) + offset;

        this.showTip({
          context: ctx,
          x: isHorizontal ? dataPos : labelPos,
          y: isHorizontal ? labelPos : dataPos,
          opt: labelTipOpt,
          isSamePos: false,
        });
      });
    }

    return drawTip;
  },

  /**
   * Draw Selected Label Tip
   * @returns {boolean} Whether drew at least one tip
   */
  drawLabelTipForHeatMap(ctx = this.bufferCtx) {
    const opt = this.options;
    const isHorizontal = !!opt.horizontal;
    const labelTipOpt = opt.selectLabel;
    const { dataIndex } = this.defaultSelectInfo;
    let drawTip = false;

    if (dataIndex) {
      drawTip = true;

      const chartRect = this.chartRect;
      const labelOffset = this.labelOffset;
      const aPos = {
        x1: chartRect.x1 + labelOffset.left,
        x2: chartRect.x2 - labelOffset.right,
        y1: chartRect.y1 + labelOffset.top,
        y2: chartRect.y2 - labelOffset.bottom,
      };
      const labelAxes = isHorizontal ? this.axesY[0] : this.axesX[0];
      const labelStartPoint = aPos[labelAxes.units.rectStart];
      const labelEndPoint = aPos[labelAxes.units.rectEnd];
      const stepInfo = isHorizontal ? this.axesSteps?.y?.[0] : this.axesSteps?.x?.[0];
      const hasWindow =
        Number.isFinite(stepInfo?.minIndex)
        && Number.isFinite(stepInfo?.maxIndex)
        && stepInfo.minIndex <= stepInfo.maxIndex;
      const startIndex = hasWindow ? stepInfo.minIndex : 0;
      const endIndex = hasWindow ? stepInfo.maxIndex : labelAxes.labels.length - 1;
      const labelCount = Math.max(1, endIndex - startIndex + 1);
      const labelGap = (labelEndPoint - labelStartPoint) / labelCount;

      const valueAxes = isHorizontal ? this.axesX[0] : this.axesY[0];
      const offset = 6 * (isHorizontal ? 1 : -1);
      const gp = aPos[valueAxes.units.rectEnd] + offset;

      dataIndex?.forEach((index) => {
        // 화면 밖 라벨의 tip 은 그리지 않는다.
        if (index < startIndex || index > endIndex) {
          return;
        }
        const labelCenter = Math.round(labelStartPoint + labelGap * (index - startIndex));
        const dp = labelCenter + labelGap / 2;

        this.showTip({
          context: ctx,
          x: isHorizontal ? gp : dp,
          y: isHorizontal ? dp : gp,
          opt: labelTipOpt,
          isSamePos: false,
        });
      });
    }

    return drawTip;
  },

  /**
   * Calculate x, y position to draw text tip
   * @param {object} param     object for drawing text tip
   *
   * @returns {undefined}
   */
  drawTextTip(param) {
    const isHorizontal = !!this.options.horizontal;
    const ctx = param.ctx ?? this.bufferCtx;
    const { graphX, graphY, xArea, yArea, xsp, xep, ysp } = param;
    const { dp, value, text, opt, type, tipType, isSamePos, seriesOpt } = param;

    const arrowSize = 4;
    const borderRadius = 4;
    const { fontSize, fontFamily, fontWeight, height: maxTipHeight } = opt.tipStyle;
    const textStyle = `normal normal ${fontWeight} ${fontSize}px ${fontFamily}`;

    let offset = 1;
    if (type === 'line') {
      offset += 6;
    } else if (type === 'scatter') {
      offset += seriesOpt?.pointSize;
    } else if (type === 'bar') {
      offset += 4;
    }

    let gp;
    let tdp = dp;

    if (opt.fixedPosTop) {
      if (isHorizontal) {
        gp = Canvas.calculateX(graphX.graphMax, graphX.graphMin, graphX.graphMax, xArea, xsp);
        gp += offset;
      } else {
        gp = Canvas.calculateY(graphY.graphMax, graphY.graphMin, graphY.graphMax, yArea, ysp);
        gp -= offset;
      }
    } else if (isHorizontal) {
      const _value = Math.min(Math.max(value, graphX.graphMin), graphX.graphMax);
      gp = Canvas.calculateX(_value, graphX.graphMin, graphX.graphMax, xArea, xsp);
      gp = value < 0 ? gp - offset : gp + offset;
    } else {
      const adjustedValue = type === 'bar' && value < 0 ? 0 : value;
      const _value = Math.min(Math.max(adjustedValue, graphY.graphMin), graphY.graphMax);
      gp = Canvas.calculateY(_value, graphY.graphMin, graphY.graphMax, yArea, ysp);
      gp = adjustedValue < 0 ? gp + offset : gp - offset;
    }

    let maxTipType = 'center';

    ctx.save();
    ctx.font = textStyle;
    const maxTipWidth = Math.round(Math.max(ctx.measureText(text).width + 12, 40));

    if (!isHorizontal) {
      if (dp + maxTipWidth / 2 > xep - 10) {
        maxTipType = 'right';
        tdp -= maxTipWidth / 2 - arrowSize * 2;
      } else if (dp - maxTipWidth / 2 < xsp + 10) {
        maxTipType = 'left';
        tdp += maxTipWidth / 2 - arrowSize * 2;
      }
    }

    ctx.restore();

    if (opt.showTextTip || tipType === 'max') {
      this.showTextTip({
        context: ctx,
        type: maxTipType,
        width: maxTipWidth,
        height: maxTipHeight,
        x: isHorizontal ? gp + maxTipWidth / 2 : tdp,
        y: isHorizontal ? tdp + maxTipHeight / 2 : gp,
        opt,
        arrowSize,
        borderRadius,
        text,
        textStyle,
        isNegative: value < 0,
      });
    }

    if (opt.showTip && tipType === 'sel') {
      this.showTip({
        context: ctx,
        x: isHorizontal ? gp : dp,
        y: isHorizontal ? dp : gp,
        opt,
        isSamePos,
      });
    }
  },

  /**
   * Draw text tip
   * @param {object} param     object for drawing text tip
   *
   * @returns {undefined}
   */
  showTextTip(param) {
    const isHorizontal = !!this.options.horizontal;
    const { type, width, height, x, y, arrowSize, borderRadius, text, opt, textStyle, isNegative } =
      param;

    const ctx = param.context;

    let sx = x - width / 2;
    let ex = x + width / 2;
    const sy = y - height;
    const ey = y;

    if (isNegative) {
      if (isHorizontal) {
        sx = x - width / 2 - width;
        ex = x - width / 2;
      }
    }

    ctx.save();
    ctx.font = textStyle;

    ctx.fillStyle = opt.tipBackground ?? opt.tipStyle.background;
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.moveTo(sx + borderRadius, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy + borderRadius);
    ctx.lineTo(sx, ey - borderRadius);
    ctx.quadraticCurveTo(sx, ey, sx + borderRadius, ey);
    ctx.lineTo(ex - borderRadius, ey);
    ctx.quadraticCurveTo(ex, ey, ex, ey - borderRadius);
    ctx.lineTo(ex, sy + borderRadius);
    ctx.quadraticCurveTo(ex, sy, ex - borderRadius, sy);
    ctx.lineTo(sx + borderRadius, sy);
    ctx.closePath();
    ctx.fill();

    // draw arrow
    ctx.beginPath();
    if (isHorizontal) {
      if (isNegative) {
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex, sy + borderRadius + arrowSize / 2);
        ctx.lineTo(ex + arrowSize, ey - height / 2);
        ctx.lineTo(ex, ey - borderRadius - arrowSize / 2);
      } else {
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + borderRadius + arrowSize / 2);
        ctx.lineTo(sx - arrowSize, ey - height / 2);
        ctx.lineTo(sx, ey - borderRadius - arrowSize / 2);
      }

      ctx.closePath();
      ctx.fill();
    } else {
      if (isNegative) {
        if (type === 'left') {
          ctx.lineTo(sx + borderRadius + arrowSize, ey + arrowSize);
          ctx.lineTo(sx + borderRadius + arrowSize * 2, ey);
        } else if (type === 'right') {
          ctx.lineTo(ex - arrowSize * 2 - borderRadius, ey);
          ctx.lineTo(ex - arrowSize - borderRadius, ey + arrowSize);
        } else {
          ctx.lineTo(x - arrowSize, ey);
          ctx.lineTo(x, ey + arrowSize);
          ctx.lineTo(x + arrowSize, ey);
        }
      } else if (!isNegative) {
        if (type === 'left') {
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + borderRadius + arrowSize, ey + arrowSize);
          ctx.lineTo(sx + borderRadius + arrowSize * 2, ey);
        } else if (type === 'right') {
          ctx.moveTo(ex, sy);
          ctx.lineTo(ex - arrowSize * 2 - borderRadius, ey);
          ctx.lineTo(ex - arrowSize - borderRadius, ey + arrowSize);
        } else {
          ctx.lineTo(x - arrowSize, ey);
          ctx.lineTo(x, ey + arrowSize);
          ctx.lineTo(x + arrowSize, ey);
        }
      }

      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
    ctx.save();
    ctx.font = textStyle;
    ctx.fillStyle = opt.tipTextColor ?? opt.tipStyle.textColor;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(`${text}`, sx + width / 2, sy + height / 2);
    ctx.restore();
  },

  /**
   * Draw arrow tip
   * @param {object} param     object for drawing arrow tip
   *
   * @returns {undefined}
   */
  showTip(param) {
    const isHorizontal = !!this.options.horizontal;
    const { x, y, opt, isSamePos } = param;
    const ctx = param.context;
    const offset = isSamePos ? 24 : 0;
    const cy = y - offset;
    ctx.save();

    ctx.fillStyle = opt.tipBackground ?? opt.tipStyle.background;
    ctx.beginPath();
    ctx.moveTo(x, cy);
    if (isHorizontal) {
      ctx.lineTo(x + 6, cy - 6);
      ctx.lineTo(x + 6, cy + 6);
    } else {
      ctx.lineTo(x + 6, cy - 6);
      ctx.lineTo(x - 6, cy - 6);
    }
    ctx.lineTo(x, cy);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  },
};

export default modules;
