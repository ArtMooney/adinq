<script setup>
const staticContentStore = useStaticContentStore();
const staticContent = computed(
  () => staticContentStore.getContentByTitle("page - Avregistrera").content,
);

useNoIndexSeo("Avregistrera");

definePageMeta({
  ssr: true,
});
</script>

<template>
  <div class="flex h-full w-full grow flex-col items-center justify-center">
    <div class="mx-4 my-20 flex flex-col gap-8 sm:mx-8">
      <h4 v-if="!successMessage" class="text-left">
        {{ staticContent.form.title }}
      </h4>

      <MailForm
        action="unsubscribe"
        @sent="successMessage = true"
        v-if="!successMessage"
      >
        <input
          name="email"
          type="email"
          :placeholder="staticContent.form.input"
          required
          autocomplete="email"
        />

        <input type="hidden" name="subject" value="avregistrera" />
        <template #notice>
          <p class="mt-2 max-w-2xl text-[12px] text-gray-300">
            * När du skickar din email till oss tas du bort från vår maillista.
            Inga uppgifter lagras på denna webbplats.
          </p>
        </template>
      </MailForm>

      <div v-if="successMessage">
        <div class="my-12 w-full bg-green-900 p-8 text-center">
          Ni kommer nu att tas bort från vår maillista.
        </div>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: "Avregistrera",

  data: () => ({ successMessage: false }),
};
</script>
