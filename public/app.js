(() => {
  const API_BASE = '/api/animes';
  const SEARCH_API = '/api/animes/search';
  const WATCH_LOGS_API = '/api/watch-logs';
  const REVIEWS_API = '/api/reviews';
  const CUSTOM_LISTS_API = '/api/custom-lists';
  const INTEGRATION_API = '/api/integration/anime-full';

  const STATUSES = ['Viendo', 'Visto', 'Por ver', 'Dropeado'];
  const TIERS = ['Sin asignar', 'S', 'A', 'B', 'C', 'D'];
  const DEBOUNCE_MS = 350;

  const state = {
    savedAnimes: [],
    customLists: [],
    reviews: [],
    searchResults: [],
    selectedAnime: null,
    activeTab: 'search',
    activeFilter: 'Todos',
    draggedAnimeId: null,
    debounceTimer: null,
    searchAbortController: null,
    hybridContext: null, // { mal_id, animeId, watchLogs }
  };

  // Referencias al DOM
  const dom = {
    brandHome: document.getElementById('brand-home'),
    navTabs: document.querySelectorAll('.nav-tab'),
    views: {
      search: document.getElementById('view-search'),
      lists: document.getElementById('view-lists'),
      tierlist: document.getElementById('view-tierlist'),
      mongodb: document.getElementById('view-mongodb'),
    },
    totalSavedBadge: document.getElementById('total-saved-badge'),

    // Buscador
    searchWrapper: document.getElementById('search-wrapper'),
    searchForm: document.getElementById('search-form'),
    searchInput: document.getElementById('search-input'),
    searchBtn: document.getElementById('search-btn'),
    searchDropdown: document.getElementById('search-dropdown'),
    quickSuggestions: document.getElementById('quick-suggestions'),
    toggleManualBtn: document.getElementById('toggle-manual-btn'),
    manualForm: document.getElementById('manual-anime-form'),
    cancelManualBtn: document.getElementById('cancel-manual-btn'),
    manualTitle: document.getElementById('manual-title'),
    manualImage: document.getElementById('manual-image'),
    manualEpisodes: document.getElementById('manual-episodes'),
    manualStatus: document.getElementById('manual-status'),
    manualSubmitBtn: document.getElementById('manual-submit-btn'),
    searchStatus: document.getElementById('search-status'),
    searchDetail: document.getElementById('search-detail'),

    // Mis Listas
    listFilters: document.getElementById('list-filters'),
    listsGrid: document.getElementById('lists-grid'),
    listsEmpty: document.getElementById('lists-empty'),
    goToSearchBtn: document.getElementById('go-to-search-btn'),

    // Tier List
    dropzones: document.querySelectorAll('.tier-dropzone'),
    unassignedCount: document.getElementById('unassigned-count'),

    // MongoDB: Colecciones & Reseñas
    customListForm: document.getElementById('custom-list-form'),
    customListEditId: document.getElementById('custom-list-edit-id'),
    customListName: document.getElementById('custom-list-name'),
    customListDesc: document.getElementById('custom-list-desc'),
    customListAnimePicker: document.getElementById('custom-list-anime-picker'),
    customListCancelBtn: document.getElementById('custom-list-cancel-btn'),
    customListSubmitBtn: document.getElementById('custom-list-submit-btn'),
    customListsContainer: document.getElementById('custom-lists-container'),

    reviewForm: document.getElementById('review-form'),
    reviewEditId: document.getElementById('review-edit-id'),
    reviewAnimeSelect: document.getElementById('review-anime-select'),
    reviewOpinion: document.getElementById('review-opinion'),
    reviewTags: document.getElementById('review-tags'),
    reviewSpoilers: document.getElementById('review-spoilers'),
    reviewCancelBtn: document.getElementById('review-cancel-btn'),
    reviewSubmitBtn: document.getElementById('review-submit-btn'),
    reviewsContainer: document.getElementById('reviews-container'),

    // Modal Híbrido
    hybridModal: document.getElementById('hybrid-modal'),
    hybridModalClose: document.getElementById('hybrid-modal-close'),
    hybridPoster: document.getElementById('hybrid-poster'),
    hybridModalTitle: document.getElementById('hybrid-modal-title'),
    hybridModalSubtitle: document.getElementById('hybrid-modal-subtitle'),
    hybridLoading: document.getElementById('hybrid-loading'),
    hybridBody: document.getElementById('hybrid-body'),
    hybridSqlBadge: document.getElementById('hybrid-sql-badge'),
    hybridNosqlBadge: document.getElementById('hybrid-nosql-badge'),
    hybridSqlSummary: document.getElementById('hybrid-sql-summary'),
    watchLogForm: document.getElementById('watch-log-form'),
    watchLogEditId: document.getElementById('watch-log-edit-id'),
    watchLogEp: document.getElementById('watch-log-ep'),
    watchLogRating: document.getElementById('watch-log-rating'),
    watchLogNote: document.getElementById('watch-log-note'),
    watchLogCancelBtn: document.getElementById('watch-log-cancel-btn'),
    watchLogSubmitBtn: document.getElementById('watch-log-submit-btn'),
    watchLogsList: document.getElementById('watch-logs-list'),
    hybridCustomLists: document.getElementById('hybrid-custom-lists'),
    hybridReviewsList: document.getElementById('hybrid-reviews-list'),

    // Toasts
    toastContainer: document.getElementById('toast-container'),
  };

  // Utilidades
  const escapeHtml = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const showToast = (message, type = 'info') => {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 2800);
  };

  const getSavedByMalId = (malId) =>
    state.savedAnimes.find((anime) => Number(anime.mal_id) === Number(malId));

  const apiRequest = async (url, options = {}) => {
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Error en la petición al servidor.');
    }
    return data;
  };

  // Carga inicial de datos (Supabase + MongoDB)
  const fetchAllData = async () => {
    try {
      const [animes, customLists, reviews] = await Promise.all([
        apiRequest(API_BASE),
        apiRequest(CUSTOM_LISTS_API),
        apiRequest(REVIEWS_API),
      ]);
      state.savedAnimes = Array.isArray(animes) ? animes : [];
      state.customLists = Array.isArray(customLists) ? customLists : [];
      state.reviews = Array.isArray(reviews) ? reviews : [];
      renderAll();
    } catch (error) {
      showToast(error.message || 'Error al cargar los datos.', 'error');
    }
  };

  // CRUD Supabase Animes
  const createAnime = (payload) =>
    apiRequest(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

  const updateAnime = (id, payload) =>
    apiRequest(`${API_BASE}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

  const deleteAnime = (id) => apiRequest(`${API_BASE}/${id}`, { method: 'DELETE' });

  // Navegación entre pestañas
  const switchTab = (tabName) => {
    state.activeTab = tabName;
    dom.navTabs.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    Object.entries(dom.views).forEach(([key, section]) => {
      section.classList.toggle('active', key === tabName);
    });
  };

  // Render global
  const renderAll = () => {
    dom.totalSavedBadge.textContent = state.savedAnimes.length;
    renderSelectedAnimeDetail();
    renderLists();
    renderTierList();
    renderMongoView();
  };

  // ==========================================
  // VISTA 1: BUSCADOR (AUTOCOMPLETADO + FICHA)
  // ==========================================
  const hideDropdown = () => {
    dom.searchDropdown.classList.add('hidden');
    dom.searchInput.setAttribute('aria-expanded', 'false');
  };

  const showDropdown = () => {
    dom.searchDropdown.classList.remove('hidden');
    dom.searchInput.setAttribute('aria-expanded', 'true');
  };

  const fetchSearchResults = async (query) => {
    if (state.searchAbortController) {
      state.searchAbortController.abort();
    }
    state.searchAbortController = new AbortController();

    const response = await fetch(`${SEARCH_API}?q=${encodeURIComponent(query)}`, {
      signal: state.searchAbortController.signal,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'No se pudo completar la búsqueda.');
    }
    return Array.isArray(data) ? data : [];
  };

  const renderDropdown = (results) => {
    if (results.length === 0) {
      dom.searchDropdown.innerHTML =
        '<div class="dropdown-state">No se encontraron animes con ese título.</div>';
      showDropdown();
      return;
    }

    dom.searchDropdown.innerHTML = results
      .map((anime, index) => {
        const epText = anime.episodes > 0 ? `${anime.episodes} episodios` : 'Episodios desconocidos';
        return `
          <button type="button" class="dropdown-item" role="option" data-action="select-search-item" data-index="${index}">
            <img class="dropdown-thumb" src="${escapeHtml(anime.image_url)}" alt="${escapeHtml(anime.title)}" loading="lazy" />
            <div class="dropdown-info">
              <span class="dropdown-title">${escapeHtml(anime.title)}</span>
              <span class="dropdown-meta">${epText}</span>
            </div>
          </button>
        `;
      })
      .join('');

    showDropdown();
  };

  const performLiveSearch = async (query) => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      state.searchResults = [];
      hideDropdown();
      return;
    }

    dom.searchDropdown.innerHTML =
      '<div class="dropdown-state"><span class="spinner"></span> Buscando sugerencias...</div>';
    showDropdown();

    try {
      const results = await fetchSearchResults(trimmed);
      state.searchResults = results;
      renderDropdown(results);
    } catch (error) {
      if (error.name === 'AbortError') return;
      dom.searchDropdown.innerHTML = `<div class="dropdown-state">${escapeHtml(error.message)}</div>`;
      showDropdown();
    }
  };

  const searchAndSelectFirst = async (query) => {
    const trimmed = query.trim();
    if (!trimmed) return;

    clearTimeout(state.debounceTimer);
    hideDropdown();
    dom.searchBtn.disabled = true;
    dom.searchStatus.className = 'status-message loading';
    dom.searchStatus.innerHTML = `<span class="spinner"></span> Buscando "${escapeHtml(trimmed)}"...`;

    try {
      const results = await fetchSearchResults(trimmed);
      state.searchResults = results;
      dom.searchStatus.className = 'status-message';

      if (results.length === 0) {
        state.selectedAnime = null;
        dom.searchStatus.textContent = `No se encontraron resultados para "${trimmed}".`;
        renderSelectedAnimeDetail();
      } else {
        dom.searchStatus.textContent = '';
        state.selectedAnime = results[0];
        renderSelectedAnimeDetail();
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
      dom.searchStatus.className = 'status-message';
      dom.searchStatus.textContent = error.message || 'Ocurrió un error al buscar.';
      showToast(error.message || 'Error en la búsqueda.', 'error');
    } finally {
      dom.searchBtn.disabled = false;
    }
  };

  const renderSelectedAnimeDetail = () => {
    const anime = state.selectedAnime;
    if (!anime) {
      dom.searchDetail.innerHTML = '';
      return;
    }

    const saved = getSavedByMalId(anime.mal_id);
    const epText = anime.episodes > 0 ? `${anime.episodes} episodios` : 'Episodios desconocidos';
    const synopsisText = anime.synopsis || 'Sin sinopsis disponible.';

    const actionsHtml = saved
      ? `<div class="saved-indicator">✓ Ya está en tu lista: ${escapeHtml(saved.status)}</div>`
      : `
        <span class="detail-actions-label">Agregar a mi lista como:</span>
        <div class="detail-status-buttons">
          ${STATUSES.map(
            (st) => `
              <button type="button" class="btn btn-status-add" data-action="add-selected-anime" data-status="${st}">
                + ${st}
              </button>
            `
          ).join('')}
        </div>
      `;

    dom.searchDetail.innerHTML = `
      <article class="detail-card">
        <div class="detail-poster-wrap">
          <img class="detail-poster" src="${escapeHtml(anime.image_url)}" alt="${escapeHtml(anime.title)}" />
        </div>
        <div class="detail-content">
          <div class="detail-header">
            <h2 class="detail-title">${escapeHtml(anime.title)}</h2>
            <div class="detail-meta">
              <span class="badge">${epText}</span>
            </div>
          </div>
          <p class="detail-synopsis">${escapeHtml(synopsisText)}</p>
          <div class="detail-actions">
            ${actionsHtml}
          </div>
        </div>
      </article>
    `;
  };

  // ==========================================
  // VISTA 2: MIS LISTAS (SUPABASE SQL)
  // ==========================================
  const updateFilterCounts = () => {
    const counts = {
      Todos: state.savedAnimes.length,
      Viendo: 0,
      Visto: 0,
      'Por ver': 0,
      Dropeado: 0,
      Favoritos: 0,
    };

    state.savedAnimes.forEach((anime) => {
      if (counts[anime.status] !== undefined) {
        counts[anime.status] += 1;
      }
      if (anime.status === 'Visto' && anime.is_favorite) {
        counts.Favoritos += 1;
      }
    });

    Object.entries(counts).forEach(([key, value]) => {
      const el = dom.listFilters.querySelector(`[data-count="${key}"]`);
      if (el) el.textContent = value;
    });
  };

  const getFilteredAnimes = () => {
    if (state.activeFilter === 'Todos') return state.savedAnimes;
    if (state.activeFilter === 'Favoritos') {
      return state.savedAnimes.filter((anime) => anime.status === 'Visto' && anime.is_favorite);
    }
    return state.savedAnimes.filter((anime) => anime.status === state.activeFilter);
  };

  const renderLists = () => {
    updateFilterCounts();

    const filtered = getFilteredAnimes();
    if (filtered.length === 0) {
      dom.listsGrid.innerHTML = '';
      dom.listsEmpty.classList.remove('hidden');
      return;
    }

    dom.listsEmpty.classList.add('hidden');
    dom.listsGrid.innerHTML = filtered
      .map((anime) => {
        const epText = anime.episodes > 0 ? `${anime.episodes} eps` : '? eps';
        const tierBadge =
          anime.tier && anime.tier !== 'Sin asignar'
            ? `<span class="badge badge-tier badge-tier-${escapeHtml(anime.tier)}">Tier ${escapeHtml(anime.tier)}</span>`
            : '';

        const favoriteBtnHtml =
          anime.status === 'Visto'
            ? `
              <button
                type="button"
                class="btn-fav ${anime.is_favorite ? 'active' : ''}"
                data-action="toggle-favorite"
                data-id="${anime.id}"
                title="${anime.is_favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}"
              >
                ${anime.is_favorite ? '★ Favorito' : '☆ Favorito'}
              </button>
            `
            : '';

        return `
          <article class="anime-card" data-id="${anime.id}">
            <div class="card-poster-wrap" style="cursor:pointer" data-action="open-hybrid" data-mal-id="${anime.mal_id}">
              <img class="card-poster" src="${escapeHtml(anime.image_url)}" alt="${escapeHtml(anime.title)}" loading="lazy" />
              <div class="card-badges">
                <span class="badge">${epText}</span>
                ${tierBadge}
              </div>
            </div>
            <div class="card-body">
              <h3 class="card-title" style="cursor:pointer" data-action="open-hybrid" data-mal-id="${anime.mal_id}" title="${escapeHtml(anime.title)}">${escapeHtml(anime.title)}</h3>
              <div class="card-controls">
                <button type="button" class="btn-hybrid-open" data-action="open-hybrid" data-mal-id="${anime.mal_id}">
                  Detalle Híbrido (SQL + NoSQL)
                </button>
                <select class="card-select" data-action="change-status" data-id="${anime.id}" aria-label="Cambiar estado">
                  ${STATUSES.map(
                    (st) => `<option value="${st}" ${anime.status === st ? 'selected' : ''}>${st}</option>`
                  ).join('')}
                </select>
                <div class="card-actions-row">
                  ${favoriteBtnHtml}
                  <button
                    type="button"
                    class="btn-delete ${anime.status !== 'Visto' ? 'full' : ''}"
                    data-action="delete-anime"
                    data-id="${anime.id}"
                    title="Eliminar de mi lista"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  };

  // ==========================================
  // VISTA 3: TIER LIST (SUPABASE SQL)
  // ==========================================
  const createTierCardHtml = (anime) => `
    <div class="tier-card" draggable="true" data-id="${anime.id}" title="${escapeHtml(anime.title)}">
      <img class="tier-card-poster" src="${escapeHtml(anime.image_url)}" alt="${escapeHtml(anime.title)}" loading="lazy" />
      <div class="tier-card-footer">
        <span class="tier-card-title">${escapeHtml(anime.title)}</span>
        <select class="tier-quick-select" data-action="change-tier" data-id="${anime.id}" aria-label="Cambiar tier de ${escapeHtml(anime.title)}">
          ${TIERS.map(
            (tier) =>
              `<option value="${tier}" ${anime.tier === tier ? 'selected' : ''}>${tier === 'Sin asignar' ? '—' : `Tier ${tier}`}</option>`
          ).join('')}
        </select>
      </div>
    </div>
  `;

  const renderTierList = () => {
    const grouped = {
      S: [],
      A: [],
      B: [],
      C: [],
      D: [],
      'Sin asignar': [],
    };

    state.savedAnimes.forEach((anime) => {
      const targetTier = grouped[anime.tier] ? anime.tier : 'Sin asignar';
      grouped[targetTier].push(anime);
    });

    dom.unassignedCount.textContent = grouped['Sin asignar'].length;

    dom.dropzones.forEach((zone) => {
      const tier = zone.dataset.tier;
      const items = grouped[tier] || [];

      if (items.length === 0) {
        zone.innerHTML =
          tier === 'Sin asignar'
            ? '<span class="tier-empty-hint">No hay animes pendientes por asignar.</span>'
            : '<span class="tier-empty-hint">Arrastra animes aquí</span>';
      } else {
        zone.innerHTML = items.map(createTierCardHtml).join('');
      }
    });
  };

  const handleTierChange = async (animeId, newTier) => {
    const anime = state.savedAnimes.find((item) => String(item.id) === String(animeId));
    if (!anime || anime.tier === newTier) return;

    const previousTier = anime.tier;
    anime.tier = newTier;
    renderTierList();
    renderLists();

    try {
      const updated = await updateAnime(anime.id, { tier: newTier });
      const idx = state.savedAnimes.findIndex((item) => String(item.id) === String(anime.id));
      if (idx !== -1) state.savedAnimes[idx] = updated;
      renderTierList();
      renderLists();
      showToast(
        newTier === 'Sin asignar'
          ? `"${anime.title}" devuelto a Sin asignar.`
          : `"${anime.title}" movido a Tier ${newTier}.`,
        'success'
      );
    } catch (error) {
      anime.tier = previousTier;
      renderTierList();
      renderLists();
      showToast(error.message, 'error');
    }
  };

  // ==========================================
  // VISTA 4: COLECCIONES & RESEÑAS (MONGODB)
  // ==========================================
  const renderMongoView = () => {
    // Selector de animes para colecciones personalizadas
    const checkedIds = new Set(
      Array.from(dom.customListAnimePicker.querySelectorAll('input[type="checkbox"]:checked')).map((el) =>
        Number(el.value)
      )
    );

    if (state.savedAnimes.length === 0) {
      dom.customListAnimePicker.innerHTML =
        '<span class="mongo-item-desc">Guarda animes primero para asociarlos a una colección.</span>';
    } else {
      dom.customListAnimePicker.innerHTML = state.savedAnimes
        .map(
          (anime) => `
            <label class="picker-chip">
              <input type="checkbox" value="${anime.mal_id}" ${checkedIds.has(Number(anime.mal_id)) ? 'checked' : ''} />
              <span>${escapeHtml(anime.title)}</span>
            </label>
          `
        )
        .join('');
    }

    // Selector de anime para reseñas
    const prevSelected = dom.reviewAnimeSelect.value;
    dom.reviewAnimeSelect.innerHTML = [
      '<option value="">Selecciona un anime guardado...</option>',
      ...state.savedAnimes.map(
        (anime) => `<option value="${anime.mal_id}">${escapeHtml(anime.title)}</option>`
      ),
    ].join('');
    if (prevSelected) dom.reviewAnimeSelect.value = prevSelected;

    // Renderizar colecciones personalizadas
    if (state.customLists.length === 0) {
      dom.customListsContainer.innerHTML =
        '<p class="mongo-item-desc">No hay colecciones creadas en MongoDB todavía.</p>';
    } else {
      dom.customListsContainer.innerHTML = state.customLists
        .map((list) => {
          const animeBadges = (list.animeMalIds || [])
            .map((malId) => {
              const found = getSavedByMalId(malId);
              const label = found ? found.title : `MAL #${malId}`;
              return `<span class="tag-chip">${escapeHtml(label)}</span>`;
            })
            .join('');

          return `
            <article class="mongo-item-card">
              <div class="mongo-item-header">
                <div>
                  <h3 class="mongo-item-title">${escapeHtml(list.name)}</h3>
                  ${list.description ? `<p class="mongo-item-desc">${escapeHtml(list.description)}</p>` : ''}
                </div>
                <div class="mongo-item-actions">
                  <button type="button" class="btn-mini" data-action="edit-custom-list" data-id="${list._id}">Editar</button>
                  <button type="button" class="btn-mini btn-mini-danger" data-action="delete-custom-list" data-id="${list._id}">Eliminar</button>
                </div>
              </div>
              <div class="hybrid-tags-wrap">
                ${animeBadges || '<span class="mongo-item-desc">Sin animes asociados</span>'}
              </div>
            </article>
          `;
        })
        .join('');
    }

    // Renderizar reseñas
    if (state.reviews.length === 0) {
      dom.reviewsContainer.innerHTML =
        '<p class="mongo-item-desc">No hay reseñas registradas en MongoDB todavía.</p>';
    } else {
      dom.reviewsContainer.innerHTML = state.reviews
        .map((rev) => {
          const found = getSavedByMalId(rev.mal_id);
          const title = rev.animeTitle || (found ? found.title : `MAL #${rev.mal_id}`);
          const tagsHtml = (rev.tags || [])
            .map((tag) => `<span class="tag-chip">#${escapeHtml(tag)}</span>`)
            .join('');

          return `
            <article class="mongo-item-card">
              <div class="mongo-item-header">
                <div>
                  <h3 class="mongo-item-title">${escapeHtml(title)}</h3>
                  ${rev.hasSpoilers ? '<span class="spoiler-badge">⚠ Contiene Spoilers</span>' : ''}
                </div>
                <div class="mongo-item-actions">
                  <button type="button" class="btn-mini" data-action="edit-review" data-id="${rev._id}">Editar</button>
                  <button type="button" class="btn-mini btn-mini-danger" data-action="delete-review" data-id="${rev._id}">Eliminar</button>
                </div>
              </div>
              <p class="mongo-item-desc">${escapeHtml(rev.opinion)}</p>
              <div class="hybrid-tags-wrap">${tagsHtml}</div>
            </article>
          `;
        })
        .join('');
    }
  };

  const resetCustomListForm = () => {
    dom.customListEditId.value = '';
    dom.customListForm.reset();
    dom.customListAnimePicker
      .querySelectorAll('input[type="checkbox"]')
      .forEach((cb) => (cb.checked = false));
    dom.customListSubmitBtn.textContent = 'Crear colección';
    dom.customListCancelBtn.classList.add('hidden');
  };

  const resetReviewForm = () => {
    dom.reviewEditId.value = '';
    dom.reviewForm.reset();
    dom.reviewAnimeSelect.disabled = false;
    dom.reviewSubmitBtn.textContent = 'Guardar reseña';
    dom.reviewCancelBtn.classList.add('hidden');
  };

  // ==========================================
  // MODAL DE DETALLE HÍBRIDO (SQL + NOSQL)
  // ==========================================
  const resetWatchLogForm = () => {
    dom.watchLogEditId.value = '';
    dom.watchLogForm.reset();
    dom.watchLogSubmitBtn.textContent = '+ Registrar episodio';
    dom.watchLogCancelBtn.classList.add('hidden');
  };

  const renderHybridWatchLogs = (logs) => {
    if (!logs || logs.length === 0) {
      dom.watchLogsList.innerHTML =
        '<p class="mongo-item-desc">No hay episodios registrados en watch_logs todavía.</p>';
      return;
    }

    dom.watchLogsList.innerHTML = logs
      .map(
        (log) => `
          <div class="watch-log-item">
            <div class="watch-log-info">
              <div class="watch-log-ep">
                Episodio ${log.episode_number}
                ${log.rating ? `· ★ ${log.rating}/10` : ''}
              </div>
              ${log.note ? `<div class="watch-log-note">${escapeHtml(log.note)}</div>` : ''}
            </div>
            <div class="mongo-item-actions">
              <button type="button" class="btn-mini" data-action="edit-watch-log" data-id="${log.id}">Editar</button>
              <button type="button" class="btn-mini btn-mini-danger" data-action="delete-watch-log" data-id="${log.id}">Borrar</button>
            </div>
          </div>
        `
      )
      .join('');
  };

  const openHybridModal = async (malId) => {
    const localAnime = getSavedByMalId(malId);
    dom.hybridModal.classList.remove('hidden');
    dom.hybridLoading.classList.remove('hidden');
    dom.hybridBody.classList.add('hidden');

    dom.hybridPoster.src = localAnime?.image_url || '';
    dom.hybridPoster.alt = localAnime?.title || '';
    dom.hybridModalTitle.textContent = localAnime?.title || `Anime #${malId}`;
    dom.hybridModalSubtitle.textContent = `MAL ID: ${malId}`;
    resetWatchLogForm();

    try {
      const data = await apiRequest(`${INTEGRATION_API}/${malId}`);
      const anime = data.sql_data?.anime;
      const watchLogs = data.sql_data?.watch_logs || [];
      const reviews = data.nosql_data?.reviews || [];
      const customLists = data.nosql_data?.custom_lists || [];

      state.hybridContext = {
        mal_id: malId,
        animeId: anime?.id || null,
        watchLogs,
      };

      dom.hybridSqlBadge.textContent = data.source_sql || 'Supabase SQL';
      dom.hybridNosqlBadge.textContent = data.source_nosql || 'MongoDB NoSQL';

      if (anime) {
        dom.hybridPoster.src = anime.image_url;
        dom.hybridModalTitle.textContent = anime.title;
        dom.hybridSqlSummary.innerHTML = `
          <span class="badge">Estado: ${escapeHtml(anime.status)}</span>
          <span class="badge">Tier: ${escapeHtml(anime.tier)}</span>
          <span class="badge">Episodios: ${anime.episodes || '?'}</span>
          ${anime.is_favorite ? '<span class="badge">★ Favorito</span>' : ''}
        `;
      } else {
        dom.hybridSqlSummary.innerHTML =
          '<span class="mongo-item-desc">No registrado en Supabase.</span>';
      }

      renderHybridWatchLogs(watchLogs);

      dom.hybridCustomLists.innerHTML =
        customLists.length > 0
          ? customLists.map((list) => `<span class="tag-chip">${escapeHtml(list.name)}</span>`).join('')
          : '<span class="mongo-item-desc">No pertenece a ninguna colección aún.</span>';

      dom.hybridReviewsList.innerHTML =
        reviews.length > 0
          ? reviews
              .map(
                (rev) => `
                  <article class="mongo-item-card">
                    ${rev.hasSpoilers ? '<span class="spoiler-badge">⚠ Spoilers</span>' : ''}
                    <p class="mongo-item-desc">${escapeHtml(rev.opinion)}</p>
                    <div class="hybrid-tags-wrap">
                      ${(rev.tags || []).map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`).join('')}
                    </div>
                  </article>
                `
              )
              .join('')
          : '<p class="mongo-item-desc">Sin reseñas en MongoDB para este anime.</p>';

      dom.hybridLoading.classList.add('hidden');
      dom.hybridBody.classList.remove('hidden');
    } catch (error) {
      dom.hybridLoading.classList.add('hidden');
      showToast(error.message || 'Error al cargar el detalle híbrido.', 'error');
    }
  };

  const closeHybridModal = () => {
    dom.hybridModal.classList.add('hidden');
    state.hybridContext = null;
  };

  // ==========================================
  // EVENTOS
  // ==========================================
  const bindEvents = () => {
    // Pestañas
    dom.navTabs.forEach((tab) => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    dom.brandHome.addEventListener('click', () => switchTab('search'));
    dom.brandHome.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        switchTab('search');
      }
    });

    dom.goToSearchBtn.addEventListener('click', () => {
      switchTab('search');
      dom.searchInput.focus();
    });

    // Búsqueda con autocompletado (debounce 350ms a partir de 3 letras)
    dom.searchInput.addEventListener('input', (e) => {
      const value = e.target.value;
      clearTimeout(state.debounceTimer);
      if (value.trim().length < 3) {
        hideDropdown();
        return;
      }
      state.debounceTimer = setTimeout(() => {
        performLiveSearch(value);
      }, DEBOUNCE_MS);
    });

    document.addEventListener('click', (e) => {
      if (!dom.searchWrapper.contains(e.target)) {
        hideDropdown();
      }
    });

    dom.searchDropdown.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action="select-search-item"]');
      if (!item) return;

      const index = Number(item.dataset.index);
      const selected = state.searchResults[index];
      if (!selected) return;

      state.selectedAnime = selected;
      dom.searchInput.value = selected.title;
      dom.searchStatus.textContent = '';
      hideDropdown();
      renderSelectedAnimeDetail();
    });

    dom.searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      searchAndSelectFirst(dom.searchInput.value);
    });

    dom.quickSuggestions.addEventListener('click', (e) => {
      const chip = e.target.closest('.suggestion-chip');
      if (!chip) return;
      dom.searchInput.value = chip.dataset.query;
      searchAndSelectFirst(chip.dataset.query);
    });

    // Registro manual (Supabase)
    dom.toggleManualBtn.addEventListener('click', () => {
      const isHidden = dom.manualForm.classList.toggle('hidden');
      if (!isHidden) dom.manualTitle.focus();
    });

    dom.cancelManualBtn.addEventListener('click', () => {
      dom.manualForm.classList.add('hidden');
    });

    dom.manualForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = dom.manualTitle.value.trim();
      const image_url = dom.manualImage.value.trim();
      const episodes = Math.max(0, Number(dom.manualEpisodes.value) || 0);
      const status = dom.manualStatus.value;

      if (!title || !image_url) return;

      dom.manualSubmitBtn.disabled = true;
      dom.manualSubmitBtn.textContent = 'Guardando...';

      try {
        const saved = await createAnime({
          mal_id: Date.now(),
          title,
          image_url,
          episodes,
          status,
        });

        state.savedAnimes.unshift(saved);
        renderAll();
        dom.manualForm.reset();
        dom.manualForm.classList.add('hidden');
        showToast(`"${saved.title}" agregado manualmente a "${saved.status}".`, 'success');
      } catch (error) {
        showToast(error.message, 'error');
      } finally {
        dom.manualSubmitBtn.disabled = false;
        dom.manualSubmitBtn.textContent = 'Guardar anime';
      }
    });

    // Agregar anime desde la tarjeta de detalle
    dom.searchDetail.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action="add-selected-anime"]');
      if (!btn || !state.selectedAnime) return;

      const anime = state.selectedAnime;
      const selectedStatus = btn.dataset.status;

      const allBtns = dom.searchDetail.querySelectorAll('[data-action="add-selected-anime"]');
      allBtns.forEach((b) => (b.disabled = true));
      btn.textContent = 'Guardando...';

      try {
        const saved = await createAnime({
          mal_id: anime.mal_id,
          title: anime.title,
          image_url: anime.image_url,
          episodes: anime.episodes,
          status: selectedStatus,
        });

        state.savedAnimes.unshift(saved);
        renderAll();
        showToast(`"${saved.title}" agregado a "${saved.status}".`, 'success');
      } catch (error) {
        allBtns.forEach((b) => (b.disabled = false));
        btn.textContent = `+ ${selectedStatus}`;
        showToast(error.message, 'error');
      }
    });

    // Filtros de Mis Listas
    dom.listFilters.addEventListener('click', (e) => {
      const pill = e.target.closest('.filter-pill');
      if (!pill) return;

      state.activeFilter = pill.dataset.filter;
      dom.listFilters.querySelectorAll('.filter-pill').forEach((btn) => {
        btn.classList.toggle('active', btn === pill);
      });
      renderLists();
    });

    // Cambiar estado en Mis Listas
    dom.listsGrid.addEventListener('change', async (e) => {
      const select = e.target.closest('[data-action="change-status"]');
      if (!select) return;

      const id = select.dataset.id;
      const newStatus = select.value;
      const anime = state.savedAnimes.find((item) => String(item.id) === String(id));
      if (!anime) return;

      select.disabled = true;
      try {
        const updated = await updateAnime(id, { status: newStatus });
        const idx = state.savedAnimes.findIndex((item) => String(item.id) === String(id));
        if (idx !== -1) state.savedAnimes[idx] = updated;
        renderAll();
        showToast(`Estado actualizado a "${updated.status}".`, 'success');
      } catch (error) {
        select.value = anime.status;
        select.disabled = false;
        showToast(error.message, 'error');
      }
    });

    // Favorito, Eliminar y Abrir Detalle Híbrido en Mis Listas
    dom.listsGrid.addEventListener('click', async (e) => {
      const hybridTrigger = e.target.closest('[data-action="open-hybrid"]');
      if (hybridTrigger) {
        openHybridModal(Number(hybridTrigger.dataset.malId));
        return;
      }

      const favBtn = e.target.closest('[data-action="toggle-favorite"]');
      if (favBtn) {
        const id = favBtn.dataset.id;
        const anime = state.savedAnimes.find((item) => String(item.id) === String(id));
        if (!anime || anime.status !== 'Visto') return;

        favBtn.disabled = true;
        try {
          const updated = await updateAnime(id, { is_favorite: !anime.is_favorite });
          const idx = state.savedAnimes.findIndex((item) => String(item.id) === String(id));
          if (idx !== -1) state.savedAnimes[idx] = updated;
          renderLists();
          showToast(
            updated.is_favorite
              ? `"${updated.title}" añadido a Favoritos.`
              : `"${updated.title}" quitado de Favoritos.`,
            'success'
          );
        } catch (error) {
          favBtn.disabled = false;
          showToast(error.message, 'error');
        }
        return;
      }

      const deleteBtn = e.target.closest('[data-action="delete-anime"]');
      if (deleteBtn) {
        const id = deleteBtn.dataset.id;
        const anime = state.savedAnimes.find((item) => String(item.id) === String(id));
        if (!anime) return;

        deleteBtn.disabled = true;
        try {
          await deleteAnime(id);
          state.savedAnimes = state.savedAnimes.filter((item) => String(item.id) !== String(id));
          renderAll();
          showToast(`"${anime.title}" eliminado de tu lista.`, 'info');
        } catch (error) {
          deleteBtn.disabled = false;
          showToast(error.message, 'error');
        }
      }
    });

    // Tier List: Selector rápido y Drag & Drop
    dom.views.tierlist.addEventListener('change', (e) => {
      const select = e.target.closest('[data-action="change-tier"]');
      if (!select) return;
      handleTierChange(select.dataset.id, select.value);
    });

    dom.views.tierlist.addEventListener('mousedown', (e) => {
      const select = e.target.closest('.tier-quick-select');
      if (select) {
        const card = select.closest('.tier-card');
        if (card) card.setAttribute('draggable', 'false');
      }
    });

    dom.views.tierlist.addEventListener('mouseup', () => {
      dom.views.tierlist.querySelectorAll('.tier-card[draggable="false"]').forEach((card) => {
        card.setAttribute('draggable', 'true');
      });
    });

    dom.views.tierlist.addEventListener('dragstart', (e) => {
      const card = e.target.closest('.tier-card');
      if (!card) return;
      state.draggedAnimeId = card.dataset.id;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', card.dataset.id);
    });

    dom.views.tierlist.addEventListener('dragend', (e) => {
      const card = e.target.closest('.tier-card');
      if (card) card.classList.remove('dragging');
      state.draggedAnimeId = null;
      dom.dropzones.forEach((zone) => zone.classList.remove('drag-over'));
    });

    dom.dropzones.forEach((zone) => {
      zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        zone.classList.add('drag-over');
      });

      zone.addEventListener('dragleave', (e) => {
        if (!zone.contains(e.relatedTarget)) {
          zone.classList.remove('drag-over');
        }
      });

      zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('drag-over');
        const animeId = e.dataTransfer.getData('text/plain') || state.draggedAnimeId;
        const targetTier = zone.dataset.tier;
        if (animeId && targetTier) {
          handleTierChange(animeId, targetTier);
        }
      });
    });

    // ==========================================
    // EVENTOS MONGODB: COLECCIONES PERSONALIZADAS
    // ==========================================
    dom.customListForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = dom.customListEditId.value;
      const name = dom.customListName.value.trim();
      const description = dom.customListDesc.value.trim();
      const animeMalIds = Array.from(
        dom.customListAnimePicker.querySelectorAll('input[type="checkbox"]:checked')
      ).map((cb) => Number(cb.value));

      if (!name) return;

      dom.customListSubmitBtn.disabled = true;
      try {
        if (editId) {
          const updated = await apiRequest(`${CUSTOM_LISTS_API}/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, description, animeMalIds }),
          });
          const idx = state.customLists.findIndex((item) => item._id === editId);
          if (idx !== -1) state.customLists[idx] = updated;
          showToast(`Colección "${updated.name}" actualizada.`, 'success');
        } else {
          const created = await apiRequest(CUSTOM_LISTS_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, description, animeMalIds }),
          });
          state.customLists.unshift(created);
          showToast(`Colección "${created.name}" creada en MongoDB.`, 'success');
        }
        resetCustomListForm();
        renderMongoView();
      } catch (error) {
        showToast(error.message, 'error');
      } finally {
        dom.customListSubmitBtn.disabled = false;
      }
    });

    dom.customListCancelBtn.addEventListener('click', resetCustomListForm);

    dom.customListsContainer.addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-action="edit-custom-list"]');
      if (editBtn) {
        const list = state.customLists.find((item) => item._id === editBtn.dataset.id);
        if (!list) return;
        dom.customListEditId.value = list._id;
        dom.customListName.value = list.name;
        dom.customListDesc.value = list.description || '';
        const selectedSet = new Set((list.animeMalIds || []).map(Number));
        dom.customListAnimePicker.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
          cb.checked = selectedSet.has(Number(cb.value));
        });
        dom.customListSubmitBtn.textContent = 'Actualizar colección';
        dom.customListCancelBtn.classList.remove('hidden');
        dom.customListName.focus();
        return;
      }

      const delBtn = e.target.closest('[data-action="delete-custom-list"]');
      if (delBtn) {
        const id = delBtn.dataset.id;
        delBtn.disabled = true;
        try {
          await apiRequest(`${CUSTOM_LISTS_API}/${id}`, { method: 'DELETE' });
          state.customLists = state.customLists.filter((item) => item._id !== id);
          renderMongoView();
          showToast('Colección eliminada.', 'info');
        } catch (error) {
          delBtn.disabled = false;
          showToast(error.message, 'error');
        }
      }
    });

    // ==========================================
    // EVENTOS MONGODB: RESEÑAS
    // ==========================================
    dom.reviewForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = dom.reviewEditId.value;
      const mal_id = Number(dom.reviewAnimeSelect.value);
      const selectedAnime = getSavedByMalId(mal_id);
      const opinion = dom.reviewOpinion.value.trim();
      const tags = dom.reviewTags.value
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const hasSpoilers = dom.reviewSpoilers.checked;

      if (!mal_id || !opinion) return;

      dom.reviewSubmitBtn.disabled = true;
      try {
        if (editId) {
          const updated = await apiRequest(`${REVIEWS_API}/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ opinion, tags, hasSpoilers }),
          });
          const idx = state.reviews.findIndex((item) => item._id === editId);
          if (idx !== -1) state.reviews[idx] = updated;
          showToast('Reseña actualizada en MongoDB.', 'success');
        } else {
          const created = await apiRequest(REVIEWS_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mal_id,
              animeTitle: selectedAnime?.title || '',
              opinion,
              tags,
              hasSpoilers,
            }),
          });
          state.reviews.unshift(created);
          showToast('Reseña guardada en MongoDB.', 'success');
        }
        resetReviewForm();
        renderMongoView();
      } catch (error) {
        showToast(error.message, 'error');
      } finally {
        dom.reviewSubmitBtn.disabled = false;
      }
    });

    dom.reviewCancelBtn.addEventListener('click', resetReviewForm);

    dom.reviewsContainer.addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-action="edit-review"]');
      if (editBtn) {
        const rev = state.reviews.find((item) => item._id === editBtn.dataset.id);
        if (!rev) return;
        dom.reviewEditId.value = rev._id;
        dom.reviewAnimeSelect.value = String(rev.mal_id);
        dom.reviewAnimeSelect.disabled = true;
        dom.reviewOpinion.value = rev.opinion || '';
        dom.reviewTags.value = (rev.tags || []).join(', ');
        dom.reviewSpoilers.checked = Boolean(rev.hasSpoilers);
        dom.reviewSubmitBtn.textContent = 'Actualizar reseña';
        dom.reviewCancelBtn.classList.remove('hidden');
        dom.reviewOpinion.focus();
        return;
      }

      const delBtn = e.target.closest('[data-action="delete-review"]');
      if (delBtn) {
        const id = delBtn.dataset.id;
        delBtn.disabled = true;
        try {
          await apiRequest(`${REVIEWS_API}/${id}`, { method: 'DELETE' });
          state.reviews = state.reviews.filter((item) => item._id !== id);
          renderMongoView();
          showToast('Reseña eliminada.', 'info');
        } catch (error) {
          delBtn.disabled = false;
          showToast(error.message, 'error');
        }
      }
    });

    // ==========================================
    // EVENTOS MODAL HÍBRIDO & WATCH LOGS (SQL)
    // ==========================================
    dom.hybridModalClose.addEventListener('click', closeHybridModal);
    dom.hybridModal.addEventListener('click', (e) => {
      if (e.target === dom.hybridModal) closeHybridModal();
    });

    dom.watchLogCancelBtn.addEventListener('click', resetWatchLogForm);

    dom.watchLogForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.hybridContext?.animeId) return;

      const editId = dom.watchLogEditId.value;
      const episode_number = Number(dom.watchLogEp.value);
      const rating = dom.watchLogRating.value !== '' ? Number(dom.watchLogRating.value) : null;
      const note = dom.watchLogNote.value.trim();

      dom.watchLogSubmitBtn.disabled = true;
      try {
        if (editId) {
          const updated = await apiRequest(`${WATCH_LOGS_API}/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ episode_number, rating, note }),
          });
          const idx = state.hybridContext.watchLogs.findIndex(
            (item) => String(item.id) === String(editId)
          );
          if (idx !== -1) state.hybridContext.watchLogs[idx] = updated;
          showToast(`Episodio ${updated.episode_number} actualizado en Supabase.`, 'success');
        } else {
          const created = await apiRequest(WATCH_LOGS_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              anime_id: state.hybridContext.animeId,
              episode_number,
              rating,
              note,
            }),
          });
          state.hybridContext.watchLogs.push(created);
          state.hybridContext.watchLogs.sort((a, b) => a.episode_number - b.episode_number);
          showToast(`Episodio ${created.episode_number} registrado en Supabase.`, 'success');
        }
        resetWatchLogForm();
        renderHybridWatchLogs(state.hybridContext.watchLogs);
      } catch (error) {
        showToast(error.message, 'error');
      } finally {
        dom.watchLogSubmitBtn.disabled = false;
      }
    });

    dom.watchLogsList.addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-action="edit-watch-log"]');
      if (editBtn && state.hybridContext) {
        const log = state.hybridContext.watchLogs.find(
          (item) => String(item.id) === String(editBtn.dataset.id)
        );
        if (!log) return;
        dom.watchLogEditId.value = log.id;
        dom.watchLogEp.value = log.episode_number;
        dom.watchLogRating.value = log.rating ?? '';
        dom.watchLogNote.value = log.note || '';
        dom.watchLogSubmitBtn.textContent = 'Actualizar episodio';
        dom.watchLogCancelBtn.classList.remove('hidden');
        return;
      }

      const delBtn = e.target.closest('[data-action="delete-watch-log"]');
      if (delBtn && state.hybridContext) {
        const id = delBtn.dataset.id;
        delBtn.disabled = true;
        try {
          await apiRequest(`${WATCH_LOGS_API}/${id}`, { method: 'DELETE' });
          state.hybridContext.watchLogs = state.hybridContext.watchLogs.filter(
            (item) => String(item.id) !== String(id)
          );
          renderHybridWatchLogs(state.hybridContext.watchLogs);
          showToast('Registro de episodio eliminado.', 'info');
        } catch (error) {
          delBtn.disabled = false;
          showToast(error.message, 'error');
        }
      }
    });
  };

  // Inicialización
  bindEvents();
  fetchAllData();
})();
