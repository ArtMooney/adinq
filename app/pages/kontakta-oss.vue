<script setup>
import IconQlementineIconsChevronDoubleDown16 from "~icons/qlementine-icons/chevron-double-down-16";

const staticContentStore = useStaticContentStore();
const staticContent = computed(
  () => staticContentStore.getContentByTitle("page - Kontakta oss").content,
);

useCmsSeo("SEO page - Kontakta oss");

definePageMeta({
  ssr: true,
});
</script>

<template>
  <Heading>
    <template #heading-content>
      <NuxtImg
        src="hands-holding-each-others-arms.jpg"
        alt=""
        class="h-full w-full object-cover"
        sizes="500px sm:640px md:768px lg:1024px xl:1280px 2xl:1536px"
        width="2000"
        height="3000"
        densities="x1"
        format="webp"
      />

      <div class="absolute inset-0 bg-[#2f3f4d]/50"></div>

      <div
        class="absolute inset-0 flex flex-col items-center justify-center text-center"
      >
        <h1 class="mx-10 mb-8 md:mx-30">{{ staticContent.header.title }}</h1>

        <NuxtLink
          :to="{ path: '/kontakta-oss', hash: '#kontakta-oss' }"
          class="absolute bottom-8 flex w-full items-center justify-center"
        >
          <IconQlementineIconsChevronDoubleDown16
            class="h-12 min-h-12 w-12 min-w-12 cursor-pointer opacity-70 hover:opacity-100"
          ></IconQlementineIconsChevronDoubleDown16>
        </NuxtLink>
      </div>
    </template>
  </Heading>

  <div
    id="kontakta-oss"
    class="my-32 flex max-w-5xl flex-col gap-8 px-4 sm:px-8 lg:mx-auto"
  >
    <h3 class="text-center sm:px-8 md:px-12">
      {{ staticContent.header.title }}
    </h3>

    <p
      class="mb-12 text-center sm:px-16 md:px-32"
      v-html="formatText(staticContent.contactForm.text)"
    ></p>

    <MailForm
      action="contact"
      @sent="successMessage = true"
      v-if="!successMessage"
    >
      <input
        name="name"
        type="text"
        placeholder="Namn"
        required
        autocomplete="name"
      />

      <input
        name="email"
        type="email"
        placeholder="Email"
        required
        autocomplete="email"
      />

      <input
        name="company"
        type="text"
        placeholder="Företagsnamn"
        required
        autocomplete="organization"
      />

      <input
        name="phone"
        type="tel"
        placeholder="Telefon"
        required
        autocomplete="tel"
      />

      <input
        name="city"
        type="text"
        placeholder="Stad"
        required
        autocomplete="address-level2"
      />

      <textarea
        name="message"
        type="message"
        placeholder="Meddelande"
        required
        maxlength="5000"
        class="message"
      ></textarea>

      <label class="flex items-center gap-2">
        <input
          type="radio"
          name="subject"
          value="allmanna-fragor"
          checked
          required
        />
        <span>Allmänna frågor</span>
      </label>
      <label class="flex items-center gap-2">
        <input type="radio" name="subject" value="ekonomi-fragor" required />
        <span>Ekonomi frågor</span>
      </label>

      <template #notice>
        <p class="mt-6 max-w-2xl text-[12px] text-gray-300">
          * När du skickar detta formulär vidarebefordras dina uppgifter endast
          via e-post till ADinQ AB för att kunna svara på din förfrågan.
          Uppgifterna lagras inte på denna webbplats.
        </p>
      </template>
    </MailForm>

    <div v-if="successMessage">
      <div class="my-12 w-full bg-green-900 p-8 text-center">
        Tack för ert meddelande! Vi återkommer till er snart!
      </div>
    </div>
  </div>

  <div class="mx-4 my-20 flex flex-col gap-8 sm:mx-8">
    <MarketingChannels></MarketingChannels>
  </div>
</template>

<script>
export default {
  name: "KontaktaOss",

  data: () => ({ successMessage: false }),
};
</script>
