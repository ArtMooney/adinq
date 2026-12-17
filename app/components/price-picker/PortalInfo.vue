<template>
  <div
    class="space-y-2 rounded border border-white/25 p-4 text-sm print:break-inside-avoid print:border-black/25"
  >
    <h3 class="font-body mb-0 text-base font-semibold">Så fungerar Portalen</h3>
    <p>
      Du får inloggningsuppgifter separat. I Portalen laddar du själv upp bilder
      och styr när de visas under kampanjen.
    </p>
    <template v-if="tv">
      <p>
        Använd liggande bilder i JPG eller PNG, 1920 × 1080 pixlar. Ladda endast
        upp stillbilder i Portalen.
      </p>
      <p>
        En speakerinspelning ingår. Skicka manus för
        {{ seconds.toLocaleString("sv-SE") }} sekunder och önskemål om röst till
        <a class="underline" href="mailto:produktion@adinq.se"
          >produktion@adinq.se</a
        >. Skicka även eget ljud dit för anpassning.
      </p>
      <p>
        Färdiga filmer med ljud kan skickas in separat. De delar visningstiden
        med dina bilder.
      </p>
      <div class="flex flex-wrap gap-3">
        <a
          href="https://qcard.adinq.se/?i=1795387002"
          target="_blank"
          rel="noopener noreferrer"
          class="underline"
          >Vad är Portalen? (1 min)</a
        >
        <a
          href="https://qcard.adinq.se/?i=1668500035"
          target="_blank"
          rel="noopener noreferrer"
          class="underline"
          >Användarguide (4 min)</a
        >
      </div>
    </template>
    <template v-else>
      <p>Använd JPG eller PNG i exakt upplösning för varje skärm.</p>
      <ul class="space-y-1">
        <li v-for="store in stores" :key="store.id">
          {{ store.name }} ·
          {{
            store.resolution
              ? store.resolution + " px"
              : "Kontakta oss för upplösning"
          }}
          ·
          {{
            store.supportsMotion
              ? store.motionFormat || "MP4 utan ljud"
              : "Endast stillbild"
          }}
        </li>
      </ul>
      <p v-if="stores.some((s) => s.supportsMotion)">
        På skärmar med rörligt material kan du skicka in MP4 utan ljud separat.
        Filmerna ska följa skärmens format och längd och delar visningstiden med
        dina bilder.
      </p>
    </template>
  </div>
</template>

<script>
export default {
  props: { tv: Boolean, seconds: Number, stores: Array },
};
</script>
