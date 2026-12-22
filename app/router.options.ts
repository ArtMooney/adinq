export default {
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }

    // Prisväljarens länkar är nycklar, inte ankare. Låt sidan läsa klart
    // och behålla offertlänken även efter omladdning.
    if (
      /^\/prisvaljare\/?$/.test(to.path) &&
      /^#(?:o|offert|kampanj)=/.test(to.hash)
    ) {
      return { top: 0 };
    }
    if (to.hash) {
      setTimeout(() => {
        if (window.location.hash !== to.hash) return;
        window.history.replaceState(
          history.state,
          "",
          window.location.pathname + window.location.search,
        );
      }, 800);

      return {
        el: to.hash,
        top: 50,
        behavior: "smooth",
      };
    }

    return { top: 0 };
  },
};
