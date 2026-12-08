const express = require('express');
const mongoose = require('mongoose');
const { Anime, ALLOWED_STATUSES, ALLOWED_TIERS } = require('../models/Anime');

const router = express.Router();

const ANILIST_URL = 'https://graphql.anilist.co';
const KITSU_URL = 'https://kitsu.io/api/edge/anime';
const SEARCH_TIMEOUT_MS = 5000;

const ANILIST_QUERY = `
  query ($search: String) {
    Page(page: 1, perPage: 25) {
      media(search: $search, type: ANIME, format_in: [TV, MOVIE], sort: [SEARCH_MATCH]) {
        id
        title {
          romaji
          english
        }
        coverImage {
          large
        }
        episodes
        popularity
        description(asHtml: false)
      }
    }
  }
`;

const sortAndLimitResults = (results, query) => {
  const q = query.toLowerCase();

  const getRank = (title) => {
    const t = String(title || '').toLowerCase();
    if (t.startsWith(q)) return 0;
    if (t.includes(q)) return 1;
    return 2;
  };

  return [...results]
    .sort((a, b) => {
      const rankDiff = getRank(a.title) - getRank(b.title);
      if (rankDiff !== 0) return rankDiff;
      return (b.popularity || 0) - (a.popularity || 0);
    })
    .slice(0, 10)
    .map(({ popularity, ...rest }) => rest);
};

const cleanSynopsis = (text) => {
  if (!text) return 'Sin sinopsis disponible.';
  return String(text)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const fetchWithTimeout = async (url, options = {}, timeoutMs = SEARCH_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const searchAniList = async (query) => {
  const response = await fetchWithTimeout(ANILIST_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      query: ANILIST_QUERY,
      variables: { search: query },
    }),
  });

  if (!response.ok) {
    throw new Error(`AniList respondió con estado ${response.status}`);
  }

  const json = await response.json();
  if (json.errors || !json.data?.Page?.media) {
    throw new Error('Respuesta inválida de AniList');
  }

  return json.data.Page.media.map((item) => ({
    mal_id: Number(item.id),
    title: item.title?.english || item.title?.romaji || 'Sin título',
    image_url: item.coverImage?.large || 'https://via.placeholder.com/300x450?text=Sin+Portada',
    episodes: typeof item.episodes === 'number' ? item.episodes : 0,
    popularity: typeof item.popularity === 'number' ? item.popularity : 0,
    synopsis: cleanSynopsis(item.description),
  }));
};

const searchKitsu = async (query) => {
  const url = `${KITSU_URL}?filter[text]=${encodeURIComponent(query)}&page[limit]=25&sort=-userCount`;
  const response = await fetchWithTimeout(
    url,
    {
      headers: {
        Accept: 'application/vnd.api+json',
      },
    },
    8000
  );

  if (!response.ok) {
    throw new Error(`Kitsu respondió con estado ${response.status}`);
  }

  const json = await response.json();
  const items = Array.isArray(json.data) ? json.data : [];

  return items.map((item) => {
    const attrs = item.attributes || {};
    return {
      mal_id: Number(item.id),
      title: attrs.canonicalTitle || attrs.titles?.en || attrs.titles?.en_jp || 'Sin título',
      image_url:
        attrs.posterImage?.large ||
        attrs.posterImage?.medium ||
        attrs.posterImage?.original ||
        'https://via.placeholder.com/300x450?text=Sin+Portada',
      episodes: typeof attrs.episodeCount === 'number' ? attrs.episodeCount : 0,
      popularity: typeof attrs.userCount === 'number' ? attrs.userCount : 0,
      synopsis: cleanSynopsis(attrs.synopsis || attrs.description),
    };
  });
};

// GET /api/animes/search?q=... - Buscar animes (AniList con fallback automático a Kitsu)
router.get('/search', async (req, res) => {
  const query = String(req.query.q || '').trim();
  if (!query) {
    return res.json([]);
  }

  try {
    const results = await searchAniList(query);
    return res.json(sortAndLimitResults(results, query));
  } catch (aniListError) {
    console.warn(`AniList falló (${aniListError.message}), intentando fallback con Kitsu...`);
    try {
      const fallbackResults = await searchKitsu(query);
      return res.json(sortAndLimitResults(fallbackResults, query));
    } catch (kitsuError) {
      return res.status(502).json({
        message: 'No se pudo completar la búsqueda en AniList ni en Kitsu.',
        error: kitsuError.message,
      });
    }
  }
});

// GET /api/animes - Obtener todos los animes guardados
router.get('/', async (req, res) => {
  try {
    const animes = await Anime.find().sort({ updatedAt: -1 });
    res.json(animes);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener los animes', error: error.message });
  }
});

// POST /api/animes - Guardar un nuevo anime
router.post('/', async (req, res) => {
  try {
    const { mal_id, title, image_url, episodes, status, isFavorite, tier } = req.body;

    if (!mal_id || !title || !image_url || !status) {
      return res.status(400).json({
        message: 'Los campos mal_id, title, image_url y status son obligatorios.',
      });
    }

    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        message: `Estado no válido. Valores permitidos: ${ALLOWED_STATUSES.join(', ')}.`,
      });
    }

    if (tier !== undefined && !ALLOWED_TIERS.includes(tier)) {
      return res.status(400).json({
        message: `Tier no válido. Valores permitidos: ${ALLOWED_TIERS.join(', ')}.`,
      });
    }

    const existing = await Anime.findOne({ mal_id: Number(mal_id) });
    if (existing) {
      return res.status(409).json({
        message: 'Este anime ya está guardado en tu lista.',
        anime: existing,
      });
    }

    const sanitizedFavorite = status === 'Visto' ? Boolean(isFavorite) : false;

    const newAnime = new Anime({
      mal_id: Number(mal_id),
      title: String(title).trim(),
      image_url: String(image_url).trim(),
      episodes: Number.isFinite(Number(episodes)) && Number(episodes) >= 0 ? Number(episodes) : 0,
      status,
      isFavorite: sanitizedFavorite,
      tier: tier || 'Sin asignar',
    });

    const savedAnime = await newAnime.save();
    res.status(201).json(savedAnime);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Este anime ya existe en tu lista.' });
    }
    res.status(500).json({ message: 'Error al guardar el anime', error: error.message });
  }
});

// PUT /api/animes/:id - Actualizar status, isFavorite o tier
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'ID de anime no válido.' });
    }

    const anime = await Anime.findById(id);
    if (!anime) {
      return res.status(404).json({ message: 'Anime no encontrado.' });
    }

    const { status, isFavorite, tier } = req.body;

    if (status !== undefined) {
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({
          message: `Estado no válido. Valores permitidos: ${ALLOWED_STATUSES.join(', ')}.`,
        });
      }
      anime.status = status;
    }

    if (tier !== undefined) {
      if (!ALLOWED_TIERS.includes(tier)) {
        return res.status(400).json({
          message: `Tier no válido. Valores permitidos: ${ALLOWED_TIERS.join(', ')}.`,
        });
      }
      anime.tier = tier;
    }

    // Regla de negocio: isFavorite solo puede ser true si status === "Visto"
    if (anime.status !== 'Visto') {
      if (isFavorite === true && status === undefined) {
        return res.status(400).json({
          message: 'Solo los animes con estado "Visto" pueden marcarse como favoritos.',
        });
      }
      anime.isFavorite = false;
    } else if (isFavorite !== undefined) {
      anime.isFavorite = Boolean(isFavorite);
    }

    anime.updatedAt = Date.now();
    const updatedAnime = await anime.save();
    res.json(updatedAnime);
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar el anime', error: error.message });
  }
});

// DELETE /api/animes/:id - Eliminar un anime
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'ID de anime no válido.' });
    }

    const deletedAnime = await Anime.findByIdAndDelete(id);
    if (!deletedAnime) {
      return res.status(404).json({ message: 'Anime no encontrado.' });
    }

    res.json({ message: 'Anime eliminado correctamente.', id: deletedAnime._id });
  } catch (error) {
    res.status(500).json({ message: 'Error al eliminar el anime', error: error.message });
  }
});

module.exports = router;
