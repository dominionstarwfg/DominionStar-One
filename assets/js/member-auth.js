(() => {
  // Coordinated database + browser cutover gate. Do not enable until the
  // public-safe directory projection is prepared and verified in staging.
  // This is an application routing flag, NOT an authorization boundary.
  window.DOMINIONSTAR_AGENT_DATA_FEATURES=Object.freeze({
    publicMemberProfilesV2:false
  });
  const config = window.DOMINIONSTAR_SUPABASE || {};
  const configured = Boolean(
    config.url && config.anonKey &&
    !String(config.url).includes('REPLACE_') &&
    !String(config.anonKey).includes('REPLACE_')
  );

  // Supabase's edge layer has intermittently returned Cloudflare 52x TLS
  // errors for Auth POSTs. Retry only transient upstream/network failures,
  // only for Auth writes, and only a bounded number of times. Never retry
  // credential, validation, authorization, or rate-limit responses.
  function createAuthFetch(baseFetch) {
    const retryableStatuses = new Set([502, 503, 504, 520, 521, 522, 523, 524, 525, 526]);
    const delays = [250, 650, 1300];

    return async (input, init) => {
      let request;
      try {
        request = new Request(input, init);
      } catch (_error) {
        return baseFetch(input, init);
      }

      let authUrl;
      try {
        authUrl = new URL(request.url);
      } catch (_error) {
        return baseFetch(request);
      }

      const isAuthWrite = authUrl.pathname.startsWith('/auth/v1/') &&
        request.method !== 'GET' && request.method !== 'HEAD';
      if (!isAuthWrite) return baseFetch(request);

      for (let attempt = 0; ; attempt += 1) {
        try {
          const response = await baseFetch(request.clone());
          if (!retryableStatuses.has(response.status) || attempt >= delays.length) {
            return response;
          }
        } catch (error) {
          if (!(error instanceof TypeError) || attempt >= delays.length) throw error;
        }

        await new Promise(resolve => setTimeout(resolve, delays[attempt]));
      }
    };
  }

  async function loadSupabaseLibrary() {
    if (window.supabase?.createClient) return true;

    const sources = [
      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js',
      'https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.min.js'
    ];

    for (const source of sources) {
      try {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = source;
          script.async = true;
          script.onload = resolve;
          script.onerror = reject;
          document.head.appendChild(script);
        });
        if (window.supabase?.createClient) return true;
      } catch (error) {
        console.warn('Supabase library source failed:', source, error);
      }
    }

    return false;
  }

  const loadGlobalCallManager = () => {
    if (window.DominionStarGlobalCallManager || document.querySelector('script[data-ds-global-call-manager]')) return;
    const script = document.createElement('script');
    script.src = '/assets/js/global-call-manager.js?v=9.0-executive-3.0-rc2';
    script.async = true;
    script.dataset.dsGlobalCallManager = 'true';
    document.head.appendChild(script);
  };

  window.DSAuth = {
    ready: configured,
    client: null,
    async init() {
      if (!configured) return null;
      if (this.client) return this.client;

      const loaded = await loadSupabaseLibrary();
      if (!loaded) return null;

      const nativeFetch = window.fetch.bind(window);
      this.client = window.supabase.createClient(config.url, config.anonKey, {
        global: {
          fetch: createAuthFetch(nativeFetch)
        },
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
      loadGlobalCallManager();
      return this.client;
    },
    async getSession() {
      const client = await this.init();
      return client ? (await client.auth.getSession()).data.session : null;
    },
    async signOut() {
      const client = await this.init();
      if (client) await client.auth.signOut();
      window.location.href = '/member-login/';
    }
  };
})();