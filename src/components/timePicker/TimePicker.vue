<template>
  <div class="ev-time-picker">
    <div v-if="type === 'range'" class="ev-time-picker-range">
      <div
        :class="{
          error: isWrongType.rangeStart,
          clearable,
          disabled,
          readonly,
        }"
        class="ev-time-picker-wrapper"
      >
        <input
          :value="inputStart"
          class="ev-input"
          :disabled="disabled"
          :readonly="readonly"
          :placeholder="placeholders[0]"
          @input="onInputStart"
          @focus="focusInputStartTime"
          @blur="blurInputStartTime"
          @change="changeStartTime"
        />
        <ev-icon icon="ev-icon-time" class="ev-input-prefix" />
        <ev-icon
          v-if="clearable"
          icon="ev-icon-error"
          class="ev-input-suffix"
          @click="clearStartTime"
        />
      </div>
      <p class="tilde">~</p>
      <div
        :class="{
          error: isWrongType.rangeEnd,
          clearable,
          disabled,
          readonly,
        }"
        class="ev-time-picker-wrapper"
      >
        <input
          :value="inputEnd"
          class="ev-input"
          :disabled="disabled"
          :readonly="readonly"
          :placeholder="placeholders[1]"
          @input="onInputEnd"
          @focus="focusInputEndTime"
          @blur="blurInputEndTime"
          @change="changeEndTime"
        />
        <ev-icon icon="ev-icon-time" class="ev-input-prefix" />
        <ev-icon
          v-if="clearable"
          icon="ev-icon-error"
          class="ev-input-suffix"
          @click="clearEndTime"
        />
      </div>
    </div>
    <div v-else class="ev-time-picker-single">
      <div
        :class="{
          error: isWrongType.single,
          clearable,
          disabled,
          readonly,
        }"
        class="ev-time-picker-wrapper"
      >
        <input
          :value="inputSingle"
          class="ev-input"
          :disabled="disabled"
          :readonly="readonly"
          :placeholder="typeof placeholder === 'string' ? placeholder : 'Enter time'"
          @input="onInputSingle"
          @focus="focusInputTime"
          @blur="blurInputTime"
          @change="changeTime"
        />
        <ev-icon icon="ev-icon-time" class="ev-input-prefix" />
        <ev-icon
          v-if="clearable"
          icon="ev-icon-error"
          class="ev-input-suffix"
          @click="clearContents"
        />
      </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, watch } from 'vue';

const TIME_REGEX = /^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/;

const normalizeRange = (value) => {
  if (Array.isArray(value)) {
    return [value[0] == null ? '' : `${value[0]}`, value[1] == null ? '' : `${value[1]}`];
  }
  return ['', ''];
};

const normalizeSingle = (value) => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return `${value}`;
  return '';
};

export default {
  name: 'EvTimePicker',
  props: {
    modelValue: {
      type: [Array, String],
      default: '',
      validator: (time) => {
        const timeRegexExp = TIME_REGEX;
        if (Array.isArray(time) && (!timeRegexExp.test(time[0]) || !timeRegexExp.test(time[1]))) {
          // range mode
          console.warn('[EVUI][TimePicker] Please check the time format in the Timepicker.');
          return false;
        }
        if (!Array.isArray(time) && !timeRegexExp.test(time)) {
          // single mode
          console.warn('[EVUI][TimePicker] Please check the time format in the Timepicker.');
          return false;
        }
        return true;
      },
    },
    type: {
      type: String,
      default: 'range',
    },
    clearable: {
      type: Boolean,
      default: false,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
    readonly: {
      type: Boolean,
      default: false,
    },
    placeholder: {
      type: [String, Array],
      required: false,
      default: undefined,
    },
  },
  emits: {
    'update:modelValue': null,
    focus: null,
    blur: null,
    change: null,
  },
  setup(props, { emit }) {
    const placeholders = computed(() => {
      const defaultValue = ['start time', 'end time'];
      if (Array.isArray(props.placeholder)) {
        return [
          typeof props.placeholder[0] === 'string' ? props.placeholder[0] : defaultValue[0],
          typeof props.placeholder[1] === 'string' ? props.placeholder[1] : defaultValue[1],
        ];
      }
      if (typeof props.placeholder === 'string') return [props.placeholder, props.placeholder];
      return defaultValue;
    });

    // Local input text. The prop array is never mutated: range values are
    // always emitted as a new array.
    const initialRange = normalizeRange(props.modelValue);
    const inputStart = ref(initialRange[0]);
    const inputEnd = ref(initialRange[1]);
    const inputSingle = ref(normalizeSingle(props.modelValue));

    // The most recent value that came from the parent (or a valid emit).
    const previousValue = ref(
      Array.isArray(props.modelValue) ? [...initialRange] : normalizeSingle(props.modelValue),
    );

    const isWrongType = reactive({
      single: false,
      rangeStart: false,
      rangeEnd: false,
    });

    const resetErrors = () => {
      isWrongType.single = false;
      isWrongType.rangeStart = false;
      isWrongType.rangeEnd = false;
    };

    watch(
      () => props.modelValue,
      (value) => {
        if (props.type === 'range') {
          const range = normalizeRange(value);
          inputStart.value = range[0];
          inputEnd.value = range[1];
          previousValue.value = [...range];
        } else {
          const single = normalizeSingle(value);
          inputSingle.value = single;
          previousValue.value = single;
        }
        resetErrors();
      },
      { deep: true },
    );

    const validTimeExp = (timeExp) => TIME_REGEX.test(timeExp);

    const emitRange = (nextStart, nextEnd) => {
      const prev = Array.isArray(previousValue.value) ? previousValue.value : ['', ''];
      const changed = nextStart !== prev[0] || nextEnd !== prev[1];
      const next = [nextStart, nextEnd];
      previousValue.value = [...next];
      if (changed) emit('update:modelValue', next);
      return next;
    };

    const onInputStart = (e) => {
      inputStart.value = e.target.value;
    };

    const onInputEnd = (e) => {
      inputEnd.value = e.target.value;
    };

    const onInputSingle = (e) => {
      inputSingle.value = e.target.value;
    };

    // startTime event for range type
    const focusInputStartTime = (e) => {
      emit('focus', e);
    };

    const blurInputStartTime = (e) => {
      emit('blur', e);
    };

    const changeStartTime = (e) => {
      if (props.disabled || props.readonly) {
        inputStart.value = previousValue.value[0] ?? '';
        return;
      }
      const prev = Array.isArray(previousValue.value) ? previousValue.value : ['', ''];
      const prevStart = prev[0];
      const end = inputEnd.value;
      let nextStart = validTimeExp(inputStart.value) ? inputStart.value : prevStart;

      if (nextStart && end && nextStart > end) {
        // A range must keep start before end: go back to the previous start.
        nextStart = prevStart;
        // If the previous start is also later than end, use end (API docs).
        if (prevStart && prevStart > end) nextStart = end;
      }

      inputStart.value = nextStart;
      isWrongType.rangeStart = false;
      inputEnd.value = end;
      const next = emitRange(nextStart, end);
      emit('change', e, next);
    };

    const clearStartTime = () => {
      if (props.disabled || props.readonly) return;
      inputStart.value = '';
      isWrongType.rangeStart = false;
      emitRange('', inputEnd.value);
    };

    // endTime event for range type
    const focusInputEndTime = (e) => {
      emit('focus', e);
    };

    const blurInputEndTime = (e) => {
      emit('blur', e);
    };

    const changeEndTime = (e) => {
      if (props.disabled || props.readonly) {
        inputEnd.value = previousValue.value[1] ?? '';
        return;
      }
      const prev = Array.isArray(previousValue.value) ? previousValue.value : ['', ''];
      const prevEnd = prev[1];
      const start = inputStart.value;
      let nextEnd = validTimeExp(inputEnd.value) ? inputEnd.value : prevEnd;

      if (start && nextEnd && start > nextEnd) {
        // A range must keep start before end: go back to the previous end.
        nextEnd = prevEnd;
        // If the previous end is also earlier than start, use start.
        if (prevEnd && start > prevEnd) nextEnd = start;
      }

      inputEnd.value = nextEnd;
      isWrongType.rangeEnd = false;
      const next = emitRange(start, nextEnd);
      emit('change', e, next);
    };

    const clearEndTime = () => {
      if (props.disabled || props.readonly) return;
      inputEnd.value = '';
      isWrongType.rangeEnd = false;
      emitRange(inputStart.value, '');
    };

    // event for single type
    const focusInputTime = (e) => {
      emit('focus', e);
    };

    const blurInputTime = (e) => {
      emit('blur', e);
    };

    const changeTime = (e) => {
      if (props.disabled || props.readonly) {
        inputSingle.value = previousValue.value;
        return;
      }
      const raw = inputSingle.value;
      if (raw === '') {
        inputSingle.value = '';
        previousValue.value = '';
        isWrongType.single = false;
        emit('update:modelValue', '');
        emit('change', e, '');
        return;
      }
      if (!validTimeExp(raw)) {
        // Revert to the latest parent value; no error border, and change
        // carries the recovered value.
        const recovered = previousValue.value;
        inputSingle.value = recovered;
        isWrongType.single = false;
        emit('change', e, recovered);
        return;
      }
      inputSingle.value = raw;
      previousValue.value = raw;
      isWrongType.single = false;
      emit('update:modelValue', raw);
      emit('change', e, raw);
    };

    const clearContents = () => {
      if (props.disabled || props.readonly) return;
      inputSingle.value = '';
      previousValue.value = '';
      isWrongType.single = false;
      emit('update:modelValue', '');
    };

    return {
      inputSingle,
      inputStart,
      inputEnd,
      isWrongType,
      previousValue,
      clearContents,
      clearStartTime,
      clearEndTime,
      focusInputTime,
      blurInputTime,
      changeTime,
      onInputSingle,
      onInputStart,
      onInputEnd,
      focusInputStartTime,
      blurInputStartTime,
      changeStartTime,
      focusInputEndTime,
      blurInputEndTime,
      changeEndTime,
      placeholders,
    };
  },
};
</script>

<style lang="scss">
@use '../../style/index.scss' as *;
@use '../../style/components/input.scss' as *;

.ev-time-picker {
  width: 100%;
  height: 35px;

  .ev-time-picker-range {
    display: flex;
    height: 100%;
    align-items: center;

    .tilde {
      padding: 0 10px;
    }
  }

  .ev-time-picker-single {
    height: 100%;
  }

  .ev-time-picker-wrapper {
    position: relative;
    width: 150px;
    height: 100%;

    .ev-input {
      padding: 0 30px;
    }
  }

  .ev-input-prefix {
    position: absolute;
    left: 0;
    padding: 10px;
  }

  .ev-input-suffix {
    position: absolute;
    right: 0;
    padding: 10px;

    &:hover {
      cursor: pointer;
    }
  }
}
</style>
