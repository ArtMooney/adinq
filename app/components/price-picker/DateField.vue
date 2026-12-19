<script setup>
import IconCalendar from "~icons/heroicons/calendar-days";
</script>
<template>
  <div class="min-w-0">
    <span class="block">{{ label }}</span>
    <div class="relative mt-2">
      <input
        :aria-label="label"
        type="text"
        inputmode="numeric"
        placeholder="ÅÅÅÅ-MM-DD"
        maxlength="10"
        class="w-full min-w-0 pr-12"
        :value="text"
        :aria-invalid="invalid"
        @input="text = $event.target.value"
        @blur="commit"
        @keydown.enter.prevent="$event.target.blur()"
      />
      <div class="absolute inset-y-0 right-0 w-12 has-focus-visible:outline-2">
        <IconCalendar
          class="pointer-events-none absolute inset-0 m-auto size-5"
        />
        <input
          type="date"
          :aria-label="'Välj i kalender – ' + label"
          :value="modelValue"
          :min="min"
          :max="max"
          class="absolute inset-0 size-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
          @change="pick($event.target.value)"
        />
      </div>
    </div>
    <p v-if="invalid" role="alert" class="mt-1 text-xs text-red-300">
      Ange ett giltigt datum<span v-if="min"> från {{ min }}</span
      ><span v-if="max"> till {{ max }}</span
      >.
    </p>
  </div>
</template>
<script>
import { parseCampaignDate } from "~/utils/pricePicker.js";
export default {
  props: { modelValue: String, label: String, min: String, max: String },
  emits: ["update:modelValue"],
  data() {
    return { text: this.modelValue || "", invalid: false };
  },
  watch: {
    modelValue(value) {
      if (value || !this.invalid) {
        this.text = value || "";
        this.invalid = false;
      }
    },
  },
  methods: {
    commit() {
      const iso = parseCampaignDate(this.text);
      this.invalid =
        !!this.text.trim() &&
        (!iso ||
          !!(this.min && iso < this.min) ||
          !!(this.max && iso > this.max));
      if (!this.invalid) this.text = iso;
      this.$emit("update:modelValue", this.invalid ? null : iso);
    },
    pick(value) {
      this.text = value;
      this.commit();
    },
  },
};
</script>
