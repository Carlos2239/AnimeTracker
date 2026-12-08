(() => {
  const API_BASE = '/api/animes';
  const SEARCH_API = '/api/animes/search';
  const STATUSES = ['Viendo', 'Visto', 'Por ver', 'Dropeado'];
  const TIERS = ['Sin asignar', 'S', 'A', 'B', 'C', 'D'];
  const DEBOUNCE_MS = 350;

  const state = {
    savedAnimes: [],
    searchResults: [],
    selectedAnime: null,
    activeTab: 'search',
    activeFilter: 'Todos',
    draggedAnimeId: null,
    debounceTimer: null,
    searchAbortController: null,
  };

  // Referencias al DOM
  const dom = {
    brandHome: document.getElementById('brand-home'),
    navTabs: document.querySelectorAll('.nav-tab'),
    views: {
      search: document.getElementById('view-search'),
      lists: document.getElementById('view-lists'),
      tierlist: document.getElementById('view-tierlist'),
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

  // API Backend
  const fetchSavedAnimes = async () => {
    try {
      const response = await fetch(API_BASE);
      if (!response.ok) throw new Error('No se pudieron cargar tus animes.');
      state.savedAnimes = await response.json();
      renderAll();
    } catch (error) {
      showToast(error.message || 'Error al conectar con el servidor.', 'error');
    }
  };

  const createAnime = async (payload) => {
    const response = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'No se pudo guardar el anime.');
    }
    return data;
  };

  const updateAnime = async (id, payload) => {
    const response = await fetch(`${API_BASE}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'No se pudo actualizar el anime.');
    }
    return data;
  };

  const deleteAnime = async (id) => {
    const response = await fetch(`${API_BASE}/${id}`, {
      method: 'DELETE',
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'No se pudo eliminar el anime.');
    }
    return data;
  };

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
  // VISTA 2: MIS LISTAS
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
      if (anime.status === 'Visto' && anime.isFavorite) {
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
      return state.savedAnimes.filter((anime) => anime.status === 'Visto' && anime.isFavorite);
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
                class="btn-fav ${anime.isFavorite ? 'active' : ''}"
                data-action="toggle-favorite"
                data-id="${anime._id}"
                title="${anime.isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}"
              >
                ${anime.isFavorite ? '★ Favorito' : '☆ Favorito'}
              </button>
            `
            : '';

        return `
          <article class="anime-card" data-id="${anime._id}">
            <div class="card-poster-wrap">
              <img class="card-poster" src="${escapeHtml(anime.image_url)}" alt="${escapeHtml(anime.title)}" loading="lazy" />
              <div class="card-badges">
                <span class="badge">${epText}</span>
                ${tierBadge}
              </div>
            </div>
            <div class="card-body">
              <h3 class="card-title" title="${escapeHtml(anime.title)}">${escapeHtml(anime.title)}</h3>
              <div class="card-controls">
                <select class="card-select" data-action="change-status" data-id="${anime._id}" aria-label="Cambiar estado">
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
                    data-id="${anime._id}"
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
  // VISTA 3: TIER LIST
  // ==========================================
  const createTierCardHtml = (anime) => `
    <div class="tier-card" draggable="true" data-id="${anime._id}" title="${escapeHtml(anime.title)}">
      <img class="tier-card-poster" src="${escapeHtml(anime.image_url)}" alt="${escapeHtml(anime.title)}" loading="lazy" />
      <div class="tier-card-footer">
        <span class="tier-card-title">${escapeHtml(anime.title)}</span>
        <select class="tier-quick-select" data-action="change-tier" data-id="${anime._id}" aria-label="Cambiar tier de ${escapeHtml(anime.title)}">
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
    const anime = state.savedAnimes.find((item) => item._id === animeId);
    if (!anime || anime.tier === newTier) return;

    const previousTier = anime.tier;
    anime.tier = newTier;
    renderTierList();
    renderLists();

    try {
      const updated = await updateAnime(animeId, { tier: newTier });
      const idx = state.savedAnimes.findIndex((item) => item._id === animeId);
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

    // Cerrar dropdown al hacer clic fuera del buscador
    document.addEventListener('click', (e) => {
      if (!dom.searchWrapper.contains(e.target)) {
        hideDropdown();
      }
    });

    // Seleccionar resultado del dropdown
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

    // Botón Buscar / Enter en formulario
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

    // Registro manual
    dom.toggleManualBtn.addEventListener('click', () => {
      const isHidden = dom.manualForm.classList.toggle('hidden');
      if (!isHidden) {
        dom.manualTitle.focus();
      }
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
      allBtns.forEach((b) => {
        b.disabled = true;
      });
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
        allBtns.forEach((b) => {
          b.disabled = false;
        });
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
      const anime = state.savedAnimes.find((item) => item._id === id);
      if (!anime) return;

      select.disabled = true;
      try {
        const updated = await updateAnime(id, { status: newStatus });
        const idx = state.savedAnimes.findIndex((item) => item._id === id);
        if (idx !== -1) state.savedAnimes[idx] = updated;
        renderAll();
        showToast(`Estado actualizado a "${updated.status}".`, 'success');
      } catch (error) {
        select.value = anime.status;
        select.disabled = false;
        showToast(error.message, 'error');
      }
    });

    // Favorito y Eliminar en Mis Listas
    dom.listsGrid.addEventListener('click', async (e) => {
      const favBtn = e.target.closest('[data-action="toggle-favorite"]');
      if (favBtn) {
        const id = favBtn.dataset.id;
        const anime = state.savedAnimes.find((item) => item._id === id);
        if (!anime || anime.status !== 'Visto') return;

        favBtn.disabled = true;
        try {
          const updated = await updateAnime(id, { isFavorite: !anime.isFavorite });
          const idx = state.savedAnimes.findIndex((item) => item._id === id);
          if (idx !== -1) state.savedAnimes[idx] = updated;
          renderLists();
          showToast(
            updated.isFavorite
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
        const anime = state.savedAnimes.find((item) => item._id === id);
        if (!anime) return;

        deleteBtn.disabled = true;
        try {
          await deleteAnime(id);
          state.savedAnimes = state.savedAnimes.filter((item) => item._id !== id);
          renderAll();
          showToast(`"${anime.title}" eliminado de tu lista.`, 'info');
        } catch (error) {
          deleteBtn.disabled = false;
          showToast(error.message, 'error');
        }
      }
    });

    // Tier List: Selector rápido (compatible con trackpads y móvil)
    dom.views.tierlist.addEventListener('change', (e) => {
      const select = e.target.closest('[data-action="change-tier"]');
      if (!select) return;
      handleTierChange(select.dataset.id, select.value);
    });

    // Evitar iniciar arrastre al interactuar con el <select>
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

    // Tier List: Drag & Drop nativo HTML5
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
  };

  // Inicialización
  bindEvents();
  fetchSavedAnimes();
})();
