const express = require('express');
const cors = require('cors');
const cheerio = require('cheerio');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS
app.use(cors());
app.use(express.json());

// In-memory cache variables
let cachedSales = [];
let lastCachedTime = null;
let isCachingInProgress = false;

// User-Agent to prevent blocking
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// Helper to wait
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Helper to parse HTML search rows
function parseSteamHTML(html) {
  const $ = cheerio.load(html);
  const games = [];

  $('.search_result_row').each((i, el) => {
    const $el = $(el);
    const id = $el.attr('data-ds-appid');
    if (!id) return; // Skip if no appid (e.g. bundles or packages without clear appid in this attribute)

    // Parse tag IDs
    let tagIds = [];
    try {
      const tagidsAttr = $el.attr('data-ds-tagids');
      if (tagidsAttr) {
        tagIds = JSON.parse(tagidsAttr);
      }
    } catch (e) {
      // Ignore JSON parse errors
    }

    const href = $el.attr('href') || '';
    const url = href.split('?')[0];

    const title = $el.find('.title').text().trim();
    const capsule = $el.find('.search_capsule img').attr('src') || '';

    // Platforms
    const platforms = [];
    if ($el.find('.platform_img.win').length) platforms.push('win');
    if ($el.find('.platform_img.mac').length) platforms.push('mac');
    if ($el.find('.platform_img.linux').length) platforms.push('linux');

    // Release date
    const releaseDate = $el.find('.search_released').text().trim();

    // Reviews
    const $review = $el.find('.search_review_summary');
    let reviewScore = '';
    let reviewTooltip = '';
    if ($review.length) {
      reviewScore = $review.attr('class').split(' ').filter(c => c !== 'search_review_summary')[0] || '';
      reviewTooltip = $review.attr('data-tooltip-html') || '';
      reviewTooltip = reviewTooltip
        .replace(/<br>/g, ' - ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&');
    }

    // Price and Discount
    const discountPctText = $el.find('.discount_pct').text().trim();
    const discountPct = discountPctText ? parseInt(discountPctText.replace(/[-+%]/g, '')) : 0;

    const originalPrice = $el.find('.discount_original_price').text().trim() || 'N/A';
    const finalPrice = $el.find('.discount_final_price').text().trim() || $el.find('.search_price').text().trim() || 'Free';

    // Price value for numeric sorting/filtering (e.g. 1650000 -> 16500)
    const priceValText = $el.find('.search_price_discount_combined').attr('data-price-final');
    const finalPriceValue = priceValText ? parseFloat(priceValText) / 100 : 0;

    games.push({
      id,
      title,
      url,
      capsule,
      platforms,
      releaseDate,
      reviewScore,
      reviewTooltip,
      discountPct,
      originalPrice,
      finalPrice,
      finalPriceValue,
      tagIds
    });
  });

  return games;
}

// Fetch single page of search results from Steam
async function fetchSteamPage(start, count = 100, term = '', tag = '') {
  const encodedTerm = encodeURIComponent(term);
  let url = `https://store.steampowered.com/search/results?specials=1&cc=VN&l=vietnamese&start=${start}&count=${count}`;
  if (encodedTerm) {
    url += `&term=${encodedTerm}`;
  }
  if (tag) {
    url += `&tags=${tag}`;
  }
  
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'vi,en-US;q=0.7,en;q=0.3'
    }
  });

  if (!res.ok) {
    throw new Error(`Steam API responded with status ${res.status}`);
  }

  const text = await res.text();
  return parseSteamHTML(text);
}

// Populate the top sales cache in the background
async function refreshCache() {
  if (isCachingInProgress) return;
  isCachingInProgress = true;
  console.log('[CACHE] Starting cache refresh...');

  try {
    const gamesMap = new Map();
    const batchSize = 100;
    const totalPages = 6; // 6 pages of 100 = 600 top games
    
    // We fetch pages sequentially with a tiny delay to avoid hitting Steam's rate limit
    for (let i = 0; i < totalPages; i++) {
      const start = i * batchSize;
      console.log(`[CACHE] Fetching games ${start} to ${start + batchSize}...`);
      try {
        const games = await fetchSteamPage(start, batchSize);
        console.log(`[CACHE] Found ${games.length} games on page ${i + 1}`);
        
        games.forEach((game, idx) => {
          if (!gamesMap.has(game.id)) {
            // Keep track of the original index for popularity sorting
            game.originalIndex = start + idx;
            gamesMap.set(game.id, game);
          }
        });

        // Small delay between requests to be gentle
        await delay(500);
      } catch (err) {
        console.error(`[CACHE] Error fetching page ${i + 1}:`, err.message);
      }
    }

    if (gamesMap.size > 0) {
      cachedSales = Array.from(gamesMap.values());
      lastCachedTime = new Date();
      console.log(`[CACHE] Refresh complete! Cached ${cachedSales.length} unique games.`);
    } else {
      console.warn('[CACHE] No games were fetched during refresh. Retaining previous cache.');
    }
  } catch (err) {
    console.error('[CACHE] Fatal error refreshing cache:', err);
  } finally {
    isCachingInProgress = false;
  }
}

// Background scheduler for cache refresh (every 15 minutes)
setInterval(() => {
  console.log('[SCHEDULE] Triggering scheduled cache refresh...');
  refreshCache();
}, 15 * 60 * 1000);

// API Endpoint to get Steam Sales
app.get('/api/sales', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 24;
    const search = (req.query.search || '').trim().toLowerCase();
    const sort = req.query.sort || 'popular';
    const minDiscount = parseInt(req.query.minDiscount) || 0;
    const maxPrice = parseFloat(req.query.maxPrice) || Infinity;
    const platforms = req.query.platforms ? req.query.platforms.split(',') : [];
    const tag = req.query.tag || '';
    const forceRefresh = req.query.refresh === 'true';

    // Force refresh or initialize empty cache
    if (forceRefresh || cachedSales.length === 0) {
      if (forceRefresh) {
        await refreshCache();
      } else {
        // If cache is empty, we must block and fetch at least the first page to serve the user immediately
        // while running the full cache update in the background
        console.log('[CACHE] Cache is empty. Fetching initial data...');
        try {
          const initialGames = await fetchSteamPage(0, 100);
          initialGames.forEach((game, idx) => {
            game.originalIndex = idx;
          });
          cachedSales = initialGames;
          lastCachedTime = new Date();
          
          // Trigger the full cache update in the background
          refreshCache();
        } catch (err) {
          return res.status(500).json({ error: 'Failed to fetch initial data from Steam: ' + err.message });
        }
      }
    }

    let results = [];

    // Search logic
    if (search) {
      // 1. First search in local cache
      const cacheMatches = cachedSales.filter(game => 
        game.title.toLowerCase().includes(search)
      );

      // 2. If search query is provided, query Steam in real-time to find matches that might not be in our top cache
      console.log(`[SEARCH] Querying Steam in real-time for: "${search}"`);
      try {
        const steamMatches = await fetchSteamPage(0, 100, search, tag);
        
        // Merge results: priority to steamMatches, deduplicated by AppID
        const mergedMap = new Map();
        
        // Add Steam matches first
        steamMatches.forEach((game, idx) => {
          game.originalIndex = idx;
          mergedMap.set(game.id, game);
        });

        // Add Cache matches
        cacheMatches.forEach(game => {
          if (!mergedMap.has(game.id)) {
            mergedMap.set(game.id, game);
          }
        });

        results = Array.from(mergedMap.values());
      } catch (err) {
        console.error(`[SEARCH] Steam search failed, falling back to cache matches only:`, err.message);
        results = cacheMatches;
      }
    } else {
      // No search term: use the full cached list
      results = [...cachedSales];
    }

    // Apply Filters
    // 1. Min Discount
    if (minDiscount > 0) {
      results = results.filter(game => game.discountPct >= minDiscount);
    }

    // 2. Max Price
    if (maxPrice < Infinity) {
      results = results.filter(game => game.finalPriceValue <= maxPrice);
    }

    // 2.5. Genre Tag
    if (tag) {
      const tagId = parseInt(tag);
      results = results.filter(game => game.tagIds && game.tagIds.includes(tagId));
    }

    // 3. Platforms
    if (platforms.length > 0) {
      results = results.filter(game => 
        platforms.every(platform => game.platforms.includes(platform))
      );
    }

    // Apply Sorting
    if (sort === 'price_asc') {
      results.sort((a, b) => a.finalPriceValue - b.finalPriceValue);
    } else if (sort === 'price_desc') {
      results.sort((a, b) => b.finalPriceValue - a.finalPriceValue);
    } else if (sort === 'discount_desc') {
      results.sort((a, b) => b.discountPct - a.discountPct);
    } else {
      // 'popular' or default: sort by the original order they appeared in Steam search
      results.sort((a, b) => (a.originalIndex ?? 9999) - (b.originalIndex ?? 9999));
    }

    // Pagination
    const totalCount = results.length;
    const totalPages = Math.ceil(totalCount / limit);
    const startIndex = (page - 1) * limit;
    const paginatedResults = results.slice(startIndex, startIndex + limit);

    res.json({
      success: true,
      data: paginatedResults,
      pagination: {
        totalCount,
        totalPages,
        currentPage: page,
        limit
      },
      cache: {
        lastUpdated: lastCachedTime ? lastCachedTime.toISOString() : null,
        isUpdating: isCachingInProgress
      }
    });

  } catch (err) {
    console.error('API Error:', err);
    res.status(500).json({ error: 'Internal Server Error: ' + err.message });
  }
});

// Simple in-memory details cache
const detailsCache = new Map();
const DETAILS_CACHE_TTL = 30 * 60 * 1000; // 30 minutes

app.get('/api/game/:id', async (req, res) => {
  const appId = req.params.id;
  if (!appId) {
    return res.status(400).json({ error: 'Missing app ID' });
  }

  // Check cache first
  if (detailsCache.has(appId)) {
    const cached = detailsCache.get(appId);
    if (Date.now() - cached.timestamp < DETAILS_CACHE_TTL) {
      console.log(`[DETAILS] Serving cached details for AppID: ${appId}`);
      return res.json(cached.data);
    }
  }

  console.log(`[DETAILS] Fetching details from Steam for AppID: ${appId}`);
  try {
    const url = `https://store.steampowered.com/api/appdetails?appids=${appId}&cc=VN&l=vietnamese`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
      }
    });

    if (!response.ok) {
      throw new Error(`Steam API responded with status ${response.status}`);
    }

    const json = await response.json();
    if (json[appId] && json[appId].success) {
      const data = json[appId].data;
      
      // Select fields to return to keep response lightweight
      const details = {
        id: appId,
        name: data.name,
        type: data.type,
        required_age: data.required_age,
        is_free: data.is_free,
        detailed_description: data.detailed_description,
        about_the_game: data.about_the_game,
        short_description: data.short_description,
        supported_languages: data.supported_languages,
        header_image: data.header_image,
        website: data.website,
        pc_requirements: data.pc_requirements,
        developers: data.developers || [],
        publishers: data.publishers || [],
        price_overview: data.price_overview,
        platforms: data.platforms,
        categories: data.categories || [],
        genres: data.genres || [],
        screenshots: data.screenshots || [],
        movies: data.movies || [],
        release_date: data.release_date
      };

      // Save to cache
      detailsCache.set(appId, {
        timestamp: Date.now(),
        data: details
      });

      return res.json(details);
    } else {
      return res.status(404).json({ error: 'Game details not found or failed on Steam Store' });
    }
  } catch (err) {
    console.error(`[DETAILS] Error fetching AppID ${appId}:`, err);
    return res.status(500).json({ error: 'Failed to fetch details: ' + err.message });
  }
});

// Serve static files from the React frontend build
app.use(express.static(path.join(__dirname, 'frontend/dist')));

// Fallback to index.html for Single Page App routing
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'frontend/dist/index.html'));
});

app.listen(PORT, () => {
  console.log(`[SERVER] Running on http://localhost:${PORT}`);
  // Lazy refresh cache after server start
  setTimeout(() => {
    refreshCache();
  }, 1000);
});

