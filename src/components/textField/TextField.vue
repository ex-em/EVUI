<template>
  <div
    class="ev-text-field"
    :class="{
      disabled,
      clearable,
      readonly,
      error: !!errorMsg,
      'show-password': showPassword,
      'show-maxlength': showMaxLength,
      [`type-${type}`]: !!type,
      'ev-text-field-prefix': $slots['icon-prefix'],
      'ev-text-field-suffix': $slots['icon-suffix'],
      'ev-text-field-prefix-suffix': $slots['icon-prefix'] && $slots['icon-suffix'],
    }"
  >
    <div class="ev-text-field-wrapper">
      <template v-if="type === 'textarea'">
        <textarea
          v-model="mv"
          class="ev-textarea"
          :placeholder="placeholder"
          :disabled="disabled"
          :readonly="readonly"
          :autocomplete="autocomplete"
          :maxlength="maxUnit === 'byte' ? null : maxLength"
          @focus="focusInput"
          @blur="blurInput"
          @input="inputMv"
          @change="changeMv"
        />
      </template>
      <template v-else>
        <input
          v-model="mv"
          class="ev-input"
          :type="inputType"
          :placeholder="placeholder"
          :disabled="disabled"
          :readonly="readonly"
          :autocomplete="autocomplete"
          :maxlength="maxUnit === 'byte' ? null : maxLength"
          @focus="focusInput"
          @blur="blurInput"
          @input="inputMv"
          @change="changeMv"
          @keyup="keyupInput"
        />
        <span
          v-if="type === 'text' && clearable"
          class="ev-text-field-icon icon-clear"
          @click="clearValue"
        >
          <i class="ev-icon-error" />
        </span>
        <span
          v-if="type === 'password' && showPassword"
          class="ev-text-field-icon icon-password"
          :class="{ on: isPasswordVisible }"
          @click="changePasswordVisible"
        >
          <i :class="isPasswordVisible ? 'ev-icon-visibility' : 'ev-icon-visibility-off'" />
        </span>
        <span v-if="type === 'search'" class="ev-text-field-icon icon-search" @click="searchValue">
          <i class="ev-icon-search" />
        </span>
        <span v-if="$slots['icon-suffix']" class="ev-text-field-icon icon-suffix">
          <slot name="icon-suffix" />
        </span>
        <span v-if="$slots['icon-prefix']" class="ev-text-field-icon icon-prefix">
          <slot name="icon-prefix" />
        </span>
      </template>
    </div>
    <div v-if="errorMsg" class="ev-text-field-error">
      {{ errorMsg }}
    </div>
    <div
      v-if="maxLength && showMaxLength"
      class="ev-text-field-maxlength"
      :class="{ max: currentLength > maxLength }"
    >
      <span class="curr-length">{{ currentLength }}</span> / {{ maxLength
      }}{{ maxUnit === 'byte' ? ' Bytes' : '' }}
    </div>
  </div>
</template>

<script>
import { ref, computed, watch } from 'vue';

export default {
  name: 'EvTextField',
  props: {
    modelValue: {
      type: [String, Number],
      default: null,
    },
    type: {
      type: String,
      default: 'text',
    },
    placeholder: {
      type: String,
      default: '',
    },
    clearable: {
      type: Boolean,
      default: false,
    },
    showPassword: {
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
    maxLength: {
      type: Number,
      default: null,
    },
    maxUnit: {
      type: String,
      default: 'count',
    },
    showMaxLength: {
      type: Boolean,
      default: false,
    },
    errorMsg: {
      type: String,
      default: '',
    },
    autocomplete: {
      type: String,
      default: 'off',
    },
    modelModifiers: {
      type: Object,
      default: () => ({}),
    },
  },
  emits: ['update:modelValue', 'focus', 'blur', 'input', 'change', 'search'],
  setup(props, { emit }) {
    const mv = computed({
      get: () => props.modelValue,
      set: (val) => emit('update:modelValue', val),
    });

    // password visible on/off
    const isPasswordVisible = ref(false);
    const changePasswordVisible = () => {
      if (props.type === 'password') {
        isPasswordVisible.value = !isPasswordVisible.value;
      }
    };

    // input type setting
    const inputType = computed(() => {
      if (props.type === 'password') {
        return isPasswordVisible.value ? 'text' : 'password';
      }
      return props.type === 'search' ? 'text' : props.type;
    });

    watch(
      () => props.type,
      (newType) => {
        if (newType !== 'password') {
          isPasswordVisible.value = false;
        }
      },
    );

    // clear input value
    const clearValue = () => {
      if (props.disabled || props.readonly) return;
      mv.value = '';
    };

    // search input
    const searchValue = () => {
      emit('search', mv.value);
    };
    const keyupInput = (e) => {
      if (props.type === 'search' && (e.key === 'Enter' || e.keyCode === 13)) {
        searchValue();
      }
    };

    // input event
    const focusInput = (e) => {
      emit('focus', e);
    };
    const blurInput = (e) => {
      if (props.modelModifiers.trim && typeof e.target.value === 'string') {
        const trimmed = e.target.value.trim();
        if (trimmed !== e.target.value) {
          mv.value = trimmed;
          e.target.value = trimmed;
        }
      }
      emit('blur', e);
    };

    const getByteLength = (text) => new TextEncoder().encode(text).length;

    const currentLength = computed(() =>
      props.maxUnit === 'byte' ? getByteLength(mv.value || '') : (mv.value || '').length,
    );

    const inputMv = (e) => {
      let value = e.target.value;

      if (props.maxLength && props.maxUnit === 'byte') {
        while (getByteLength(value) > props.maxLength) {
          value = value.slice(0, -1);
        }
        e.target.value = value;
      }

      mv.value = value;
      emit('input', value, e);
    };

    const changeMv = (e) => emit('change', mv.value, e);

    return {
      mv,
      inputType,
      isPasswordVisible,
      clearValue,
      changePasswordVisible,
      searchValue,
      keyupInput,
      focusInput,
      blurInput,
      inputMv,
      changeMv,
      currentLength,
    };
  },
};
</script>

<style lang="scss">
$icon-width: 14px !default;

@use 'sass:color';
@use '../../style/index.scss' as *;
@use '../../style/components/input.scss' as *;

.ev-text-field {
  position: relative;
  box-sizing: border-box;

  @include clearfix();

  &:hover {
    .ev-input,
    .ev-textarea {
      @include evThemify() {
        border: 1px solid evThemed('primary');
      }
    }
  }

  &-wrapper {
    position: relative;
  }

  .ev-text-field-icon {
    display: flex;
    position: absolute;
    top: 50%;
    right: calc($icon-width / 2);
    width: $icon-width;
    height: $icon-width;
    cursor: pointer;
    justify-content: center;
    align-items: center;
    z-index: 5;
    transform: translateY(-50%);
    box-sizing: border-box;

    @include evThemify() {
      color: evThemed('border-base');
    }
  }
}

@include state('clearable') {
  .ev-input {
    padding: 0 calc($input-default-padding + $icon-width) 0 $input-default-padding;
  }

  .ev-text-field-icon {
    font-size: 15px;

    &:hover {
      @include evThemify() {
        color: evThemed('primary');
      }
    }
  }
}

@include state('show-password') {
  .ev-input {
    padding: 0 calc($input-default-padding + $icon-width) 0 $input-default-padding;
  }

  .ev-text-field-icon {
    font-size: 15px;

    &:hover,
    &.on {
      @include evThemify() {
        color: evThemed('primary');
      }
    }
  }
}

@include state('type-search') {
  .ev-input {
    padding: 0 calc($input-default-padding + $icon-width) 0 $input-default-padding;
  }

  .ev-text-field-icon {
    font-size: 15px;

    &:hover {
      @include evThemify() {
        color: evThemed('primary');
      }
    }
  }
}

@include state('show-maxlength') {
  .ev-text-field-maxlength {
    float: right;
    padding: 5px 0 3px;
    text-align: right;
    font-size: 12px;

    @include evThemify() {
      color: evThemed('border-base');
    }

    .curr-length {
      @include evThemify() {
        color: color.scale(evThemed('border-base'), $lightness: -10%);
      }
    }

    &.max,
    &.max * {
      @include evThemify() {
        color: evThemed('error') !important;
      }
    }
  }
}

@include state('error') {
  .ev-text-field-error {
    float: left;
    padding: 5px 0 3px;
    font-size: 12px;
    word-break: break-all;

    @include evThemify() {
      color: evThemed('error');
    }
  }
}

@include state('ev-text-field-suffix') {
  .ev-input {
    padding: 0 calc($input-default-padding + $icon-width) 0 $input-default-padding;
  }

  .icon-suffix {
    font-size: 15px;
    cursor: default;
  }
}

@include state('ev-text-field-prefix') {
  .ev-input {
    padding: 0 $input-default-padding 0 calc($input-default-padding + $icon-width);
  }

  .icon-prefix {
    left: 7px;
    font-size: 15px;
    cursor: default;
  }
}

@include state('ev-text-field-prefix-suffix') {
  .ev-input {
    padding: 0 calc($input-default-padding + $icon-width);
  }
}
</style>
