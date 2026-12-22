import plugin from "tailwindcss/plugin";

// Scoped to the staff workspace. The toolbar uses the dark palette in both themes.
function officeTheme(dark) {
  return {
    "--paper": dark ? "#172338" : "#fff",
    "--tint": dark ? "#101b2f" : "#f8fafc",
    "--ink": dark ? "#f8fafc" : "#0f172a",
    "--muted": dark ? "#cbd5e1" : "#475569",
    "--line": dark ? "#40506a" : "#dbe3ee",
    "--secondary": dark ? "#263650" : "#f8fafc",
    "--selection": dark ? "#512334" : "#fff1f2",
    "--selected-ink": dark ? "#fecdd3" : "#be123c",
    // The existing shared form uses Tailwind's neutral and status colors.
    "--color-neutral-300": "var(--muted)",
    "--color-neutral-400": "var(--muted)",
    "--color-neutral-800": "var(--paper)",
    "--color-neutral-900": "var(--paper)",
    "--color-emerald-200": dark ? "#6ee7b7" : "#047857",
    "--color-emerald-100": "var(--color-emerald-200)",
    "--color-emerald-300": "var(--color-emerald-200)",
    "--color-amber-200": dark ? "#fde68a" : "#92400e",
    "--color-amber-100": "var(--color-amber-200)",
    "--color-amber-300": "var(--color-amber-200)",
    "--color-orange-200": "var(--color-amber-200)",
    "--color-red-300": dark ? "#fda4af" : "#be123c",
    "--color-red-200": "var(--color-red-300)",
    "--color-red-400": "var(--color-red-300)",
    "--color-sky-200": dark ? "#7dd3fc" : "#0369a1",
    color: "var(--ink)",
    colorScheme: dark ? "dark" : "light",
  };
}

export default {
  content: ["./index.html", "./src/**/*.{vue,js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        heading: ["Hanuman", "sans-serif"],
        body: ["Poppins", "sans-serif"],
      },
    },
  },
  plugins: [
    plugin(function ({ addBase, addComponents }) {
      addComponents({
        ".picker-panel": {
          "@apply rounded-2xl border border-(--line) bg-(--paper) shadow-[0_2px_4px_#0f172a06]":
            {},
        },
      });
      addBase({
        "@media screen": {
          "body:has(.picker-office)": { "@apply max-w-none bg-slate-100": {} },
          "body:has(.office-dark)": { "@apply bg-[#0b1120]": {} },
          "body:has(.picker-office) #navbar, .picker-office ~ div": {
            "@apply hidden!": {},
          },
          "div:has(> .picker-office)": { "@apply bg-inherit!": {} },
          ".picker-office": {
            ...officeTheme(false),
            "--font-heading": "var(--font-body)",
            "--text-sm": "0.8125rem",
            "--text-sm--line-height": "1.55",
            "--action": "#c90020",
            "--primary": "var(--action)",
            "--primary-hover": "#a00019",
            "@apply text-[0.875rem]": {},
          },
          ".picker-office.office-dark, .picker-office .office-tools":
            officeTheme(true),
          ".picker-office .office-tools": {
            "--primary": "#047857",
            "--primary-hover": "#065f46",
          },
          ".picker-office :is(h1,h2,h3,.h3,.h4,.h5)": {
            "@apply font-body font-semibold leading-[1.35] wrap-anywhere": {},
          },
          ".picker-office :is(.h2,.h3)": {
            "@apply text-xl leading-[1.35]": {},
          },
          ".picker-office :is(.h4,.h5)": {
            "@apply text-base leading-[1.35]": {},
          },
          ".picker-office :is(label,summary,dialog,button.transparent)": {
            "@apply text-(--ink)": {},
          },
          ".picker-office :is(input:not([type=checkbox],[type=radio]),select,textarea)":
            {
              "--color-neutral-900": "var(--tint)",
              "@apply max-w-full rounded-[0.55rem] border border-(--line) bg-(--tint) py-2 text-base text-(--ink) outline-none placeholder:text-(--muted)/85 lg:text-[0.8125rem]":
                {},
            },
          ".picker-office select": { "@apply truncate pl-2.5 pr-8": {} },
          ".picker-office :is(input[type=checkbox],input[type=radio])": {
            "@apply size-4 shrink-0 appearance-auto accent-(--action) outline-none":
              {},
          },
          ".picker-office button": {
            "@apply min-h-10 rounded-[0.55rem] py-2 text-[0.78rem] font-medium leading-[1.35] duration-150 lg:min-h-0":
              {},
          },
          ".picker-office button.secondary": {
            "@apply bg-(--secondary) text-(--ink) outline -outline-offset-1 outline-(--line) hover:outline-(--muted)":
              {},
          },
          ".picker-office button.white": {
            "@apply bg-(--primary) text-white hover:bg-(--primary-hover) disabled:bg-(--line)":
              {},
          },
          ".picker-office button:disabled": {
            "@apply text-(--muted) opacity-65": {},
          },
          ".picker-office button:is(.secondary,.transparent,.white):disabled": {
            "@apply bg-(--secondary) text-(--muted) outline-(--line)": {},
          },
          ".picker-office :is(input,textarea,select,button,summary,a):focus-visible":
            {
              "@apply outline-2 outline-offset-2 outline-sky-500": {},
            },
        },
        "@media print": {
          "body:has(#prisvaljare), body:has(#prisvaljare) :is(#__nuxt, #__nuxt > div), div:has(> #prisvaljare)":
            {
              "@apply block! min-h-0! bg-white! [page:picker]": {},
            },
          "#prisvaljare :is(h1,h2,h3)": {
            "@apply mb-[5pt] break-after-avoid font-[Arial,sans-serif] text-[13pt] leading-[1.25] font-bold":
              {},
          },
          "#prisvaljare h1": { "@apply text-[17pt]": {} },
        },
      });
    }),
    plugin(function ({ addBase }) {
      addBase({
        body: {
          "@apply mx-auto w-full max-w-screen-2xl bg-neutral-900 font-body font-normal text-white overflow-x-hidden":
            {},
        },
        "h1, .h1, h2, .h2, h3, .h3, h4, .h4, h5, .h5, h6, .h6": {
          "@apply mb-4 mt-0 font-body font-heading leading-none": {},
        },

        "h1, .h1": {
          "@apply text-4xl md:text-5xl lg:text-6xl leading-10 md:leading-14 lg:leading-16":
            {},
        },

        "h2, .h2": {
          "@apply text-3xl md:text-4xl lg:text-5xl leading-9 md:leading-13 lg:leading-15":
            {},
        },

        "h3, .h3": {
          "@apply text-2xl md:text-3xl lg:text-4xl leading-8 md:leading-12 lg:leading-14":
            {},
        },

        "h4, .h4": {
          "@apply text-xl md:text-2xl lg:text-3xl leading-7 md:leading-11 lg:leading-13":
            {},
        },

        "h5, .h5": {
          "@apply text-lg md:text-xl lg:text-2xl leading-6 md:leading-10 lg:leading-12":
            {},
        },

        "h6, .h6": {
          "@apply text-base md:text-lg lg:text-xl leading-5 md:leading-9 lg:leading-11":
            {},
        },

        "button, .button": {
          "@apply rounded px-8 py-3 text-center text-sm no-underline cursor-pointer transition-colors duration-300 ease-in-out":
            {},
          "&:disabled, &.disabled": {
            "@apply !cursor-not-allowed !pointer-events-none": {},
          },
        },

        "button.primary, .button.primary": {
          "@apply bg-neutral-800 text-white": {},
          "&:hover": {
            "@apply bg-neutral-800/80": {},
          },
          "&:focus, &.selected, &:active": {
            "@apply bg-neutral-800 outline-4 -outline-offset-4": {},
          },
          "&:disabled, &.disabled": {
            "@apply bg-neutral-700 text-neutral-500 ": {},
          },
        },

        "button.secondary, .button.secondary": {
          "@apply bg-transparent text-white outline-white outline-2 -outline-offset-2":
            {},
          "&:hover, &:focus, &.selected, &:active": {
            "@apply outline-white/80": {},
          },
          "&:disabled, &.disabled": {
            "@apply bg-neutral-800 text-neutral-600 outline-neutral-600": {},
          },
        },

        "button.white, .button.white": {
          "@apply bg-white/95 text-black outline-black": {},
          "&:hover, &:focus, &.selected, &:active": {
            "@apply bg-white/80": {},
          },
          "&:disabled, &.disabled": {
            "@apply bg-neutral-300 text-neutral-400": {},
          },
        },

        "button.transparent, .button.transparent": {
          "@apply bg-transparent text-white": {},
          "&:hover, &:focus, &.selected, &:active": {
            "@apply bg-white/10": {},
          },
          "&:disabled, &.disabled": {
            "@apply bg-neutral-800 text-neutral-600": {},
          },
        },

        "label, .label": {
          "@apply block text-white mb-2": {},
        },

        "input, .input": {
          "@apply rounded border border-white/25 px-4 py-3 placeholder:text-neutral-600 focus:border-white/50 focus:outline-none":
            {},
          "&.error, &:user-invalid": {
            "@apply !bg-rose-100 outline-rose-700 text-rose-700": {},
          },
        },

        "input[type='checkbox'], .checkbox": {
          "@apply w-5 h-5 max-w-5 max-h-5 outline-1 outline-black bg-white rounded cursor-pointer appearance-none box-border p-0 m-0":
            {},
          "&:focus": {
            "@apply outline-1": {},
          },
          "&:checked": {
            "background-image":
              "url(\"data:image/svg+xml,%3csvg viewBox='0 0 24 24' fill='none' xmlns='http://www.w3.org/2000/svg'%3e%3cpath fill-rule='evenodd' clip-rule='evenodd' d='M18.2222 6L20 7.71429L10.2222 18L4 12L5.77778 10.2857L10.2222 13.7143L18.2222 6Z' fill='black'/%3e%3c/svg%3e\")",
            "background-size": "100% 100%",
            "background-position": "center",
            "background-repeat": "no-repeat",
          },
        },

        "input[type='radio'], .radio": {
          "@apply w-5 h-5 max-w-5 max-h-5 outline-1 outline-black bg-white rounded-full cursor-pointer appearance-none box-border p-0 m-0":
            {},
          "&:focus": {
            "@apply outline-1": {},
          },
          "&:checked": {
            "@apply bg-black": {},
            "box-shadow": "inset 0 0 0 3px white",
          },
        },

        "textarea, .textarea": {
          "@apply min-h-40 rounded border border-white/25 px-4 py-3 placeholder:text-neutral-600 focus:border-white/50 focus:outline-none":
            {},
        },

        "select, .select": {
          "@apply w-full text-white px-3.5 py-3 outline outline-white/25 rounded transition-all duration-200 ease-in-out":
            {},
          "-webkit-appearance": "none",
          "-moz-appearance": "none",
          "background-image":
            "url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='gray' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e\") !important",
          "background-position": "right 1rem center !important",
          "background-repeat": "no-repeat",
          "background-size": "1.4rem",
          "&:hover": {
            "@apply border-gray-400": {},
          },
          "&:disabled, &.disabled": {
            "@apply opacity-50 cursor-not-allowed": {},
          },
          "&.error, &:user-invalid": {
            "@apply bg-rose-100 outline-rose-700 text-rose-700": {},
          },
        },
      });
    }),
  ],
  corePlugins: {
    preflight: true,
  },
};
