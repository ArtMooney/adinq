<script setup>
import IconFolder from "~icons/heroicons/folder-open";
import IconCopy from "~icons/heroicons/link";
import IconTrash from "~icons/heroicons/trash";
import IconClose from "~icons/heroicons/x-mark";
</script>
<template>
  <div>
    <button
      class="secondary flex items-center gap-2 px-3"
      aria-haspopup="dialog"
      :disabled="disabled"
      @click="open"
    >
      <IconFolder class="size-4" /> Sparade offerter
    </button>
    <dialog
      ref="drawer"
      aria-labelledby="saved-heading"
      class="office:text-(--ink) m-auto max-h-[90dvh] w-4xl max-w-[96vw] rounded-2xl bg-neutral-900 p-4 text-left text-sm text-white shadow-xl backdrop:bg-slate-950/60 sm:p-6"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 id="saved-heading" class="h4 mb-0">Sparade offerter</h2>
        <button
          class="secondary p-2"
          aria-label="Stäng"
          @click="$refs.drawer.close()"
        >
          <IconClose class="size-5" />
        </button>
      </div>
      <p class="mt-1 mb-4 text-xs text-neutral-300">
        {{ admin ? "Alla säljare" : "Dina offerter" }} · Offerterna tas bort
        efter giltighetsdatumet.
      </p>
      <div class="flex gap-2">
        <input
          ref="search"
          v-model.trim="search"
          type="search"
          class="min-w-0 flex-1"
          aria-label="Sök i sparade offerter"
          placeholder="Sök på offertnamn, kund eller nummer"
        />
        <button class="secondary px-3" :disabled="busy" @click="refresh">
          Uppdatera
        </button>
      </div>
      <p v-if="fetching || busy" role="status" class="mt-3">
        {{
          fetching && search ? "Söker i alla offerter …" : "Hämtar offerter …"
        }}
      </p>
      <p v-if="error" role="alert" class="mt-3 text-red-300">{{ error }}</p>
      <p
        v-if="!busy && !fetching && !next && !error && !filtered.length"
        class="py-8 text-center text-neutral-300"
      >
        {{
          search
            ? "Inga offerter matchar sökningen."
            : "Inga sparade offerter ännu."
        }}
      </p>
      <ul
        class="office:divide-(--line) mt-3 max-h-[55dvh] divide-y divide-white/15 overflow-auto"
      >
        <li
          v-for="offer in filtered"
          :key="offer.token"
          class="flex flex-wrap items-center gap-3 py-4"
        >
          <div class="min-w-0 flex-1 basis-65 space-y-1 break-words">
            <p class="text-xs font-semibold text-neutral-300">
              {{ offer.ref }} ·
              {{ offer.flow === "butikstv" ? "Butiks-TV" : "Storbild" }} ·
              {{ offer.count }} {{ offer.count === 1 ? "plats" : "platser" }} ·
              {{ money(offer.total) }}
            </p>
            <strong class="block">{{ offer.title }}</strong>
            <a
              class="inline-block text-xs underline"
              :href="offer.url"
              target="_blank"
              rel="noopener noreferrer"
              >Visa kundofferten i ny flik</a
            >
            <p v-if="offer.company || offer.name || offer.orgNr">
              {{
                [offer.company, offer.orgNr, offer.name]
                  .filter(Boolean)
                  .join(" · ")
              }}
            </p>
            <p class="text-xs text-neutral-300">
              {{ admin ? offer.seller + " · " : "" }}Gäller t.o.m.
              {{ offer.until }}
            </p>
            <p
              v-if="offer.orderMode === 'pending'"
              class="text-xs text-amber-200"
            >
              Inskick ej bekräftat · {{ offer.orderRef }} · Uppdatera listan.
              Kontakta support om statusen kvarstår.
            </p>
            <p
              v-else-if="offer.orderRef"
              class="text-xs font-semibold text-emerald-200"
            >
              {{
                offer.orderMode === "order" ? "Beställd" : "Förfrågan skickad"
              }}
              · {{ offer.orderRef }} ·
              {{
                new Date(offer.orderedAt).toLocaleDateString("sv-SE", {
                  timeZone: "Europe/Stockholm",
                })
              }}
            </p>
            <p v-else-if="offer.provisional" class="text-xs text-amber-200">
              Preliminär · Material saknas
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button class="white px-3" :disabled="busy" @click="load(offer)">
              {{ offer.own && !offer.orderRef ? "Öppna" : "Öppna kopia" }}
            </button>
            <button
              :disabled="busy"
              class="secondary flex items-center gap-1 px-3"
              @click="copy(offer)"
            >
              <IconCopy class="size-4" />{{
                copied === offer.token ? "Kopierad" : "Kopiera länk"
              }}
            </button>
            <button
              :disabled="busy || offer.orderMode === 'pending'"
              :aria-label="'Radera ' + offer.ref"
              class="p-2 text-red-400"
              @click="remove(offer)"
            >
              <IconTrash class="size-5" />
            </button>
          </div>
          <input
            v-if="manual === offer.token"
            readonly
            aria-label="Kopiera kundlänk"
            :value="offer.url"
            class="w-full"
            @focus="$event.target.select()"
          />
        </li>
      </ul>
      <button
        v-if="next && !search"
        class="secondary mt-3 px-3"
        :disabled="busy || fetching"
        @click="loadMore"
      >
        Visa fler offerter
      </button>
    </dialog>
  </div>
</template>
<script>
export default {
  props: {
    request: Function,
    admin: Boolean,
    disabled: Boolean,
    money: Function,
    hasChanges: Boolean,
  },
  emits: ["load", "remove", "reload"],
  data: () => ({
    entries: new Map(),
    generation: 0,
    fetching: false,
    next: null,
    search: "",
    error: "",
    busy: false,
    copied: "",
    manual: "",
  }),
  computed: {
    filtered() {
      const query = this.search.toLocaleLowerCase("sv-SE");
      const entries = [...this.entries.values()];
      if (!query) return entries;
      return entries.filter((o) =>
        [o.title, o.company, o.orgNr, o.name, o.ref, o.seller, o.orderRef]
          .join(" ")
          .toLocaleLowerCase("sv-SE")
          .includes(query),
      );
    },
  },
  watch: {
    search(value) {
      if (value && this.next && !this.fetching) return this.loadMore();
    },
  },
  methods: {
    open() {
      this.search = "";
      this.$refs.drawer.showModal();
      this.$refs.search.focus();
      return this.refresh();
    },
    async run(fn, state = "busy") {
      if (this[state]) return;
      const generation = this.generation;
      const current = () =>
        generation === this.generation && this.$refs.drawer?.open;
      this.error = this.copied = this.manual = "";
      this[state] = true;
      try {
        await fn(current);
      } catch (error) {
        if (!current()) return;
        if ([401, 403].includes(error.status)) return this.$emit("reload");
        this.error =
          error.data?.message ||
          "Det gick inte att hantera offerten. Försök igen.";
      } finally {
        if (generation === this.generation) this[state] = false;
      }
    },
    refresh() {
      this.generation++;
      this.busy = this.fetching = false;
      this.entries.clear();
      this.next = null;
      return this.loadMore();
    },
    loadMore() {
      return this.run(async (current) => {
        do {
          const { offers, next } = await this.request("campaign", {
            action: "listOffers",
            cursor: this.next,
          });
          if (!current()) return;
          for (const offer of offers) this.entries.set(offer.token, offer);
          this.next = next;
          // Sökningen sker lokalt eftersom kunduppgifterna är krypterade i D1.
          if (offers.length && !this.search) break;
        } while (this.next);
      }, "fetching");
    },
    async copy(offer) {
      try {
        await navigator.clipboard.writeText(offer.url);
        this.copied = offer.token;
      } catch {
        this.manual = offer.token;
      }
    },
    load({ token, revision }) {
      return this.run(async (current) => {
        const offer = await this.request("campaign", {
          action: "loadOffer",
          token,
          revision,
        });
        if (!current()) return;
        if (offer.copyReason || this.hasChanges) {
          const message = [
            offer.copyReason,
            offer.copyReason &&
              `Originalet kostar ${this.money(offer.total)} och kopian ${this.money(offer.copyTotal)}. Originalet och kundlänken ligger kvar oförändrade.`,
            this.hasChanges &&
              "Dina nuvarande val och kunduppgifter i formuläret ersätts.",
            offer.copyReason
              ? "Öppna en omräknad kopia?"
              : "Öppna den sparade offerten?",
          ]
            .filter(Boolean)
            .join("\n\n");
          if (!window.confirm(message)) return;
        }
        this.$refs.drawer.close();
        this.$emit("load", offer);
      });
    },
    remove({ token, ref, revision, orderRef }) {
      if (
        !window.confirm(
          `Radera ${ref}? Kundlänken slutar fungera. Ett redan inskickat ärende påverkas inte.`,
        )
      )
        return;
      this.run(async () => {
        await this.request("campaign", {
          action: "deleteOffer",
          token,
          revision,
          orderRef,
        });
        this.entries.delete(token);
        this.$emit("remove", token);
      });
    },
  },
};
</script>
