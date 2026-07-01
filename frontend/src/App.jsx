import React, { useState, useEffect } from 'react';
import { 
  Flame, 
  Search, 
  RefreshCw, 
  ExternalLink, 
  Monitor, 
  Apple, 
  Terminal, 
  HelpCircle, 
  ChevronDown, 
  Info,
  ChevronLeft,
  ChevronRight,
  Frown
} from 'lucide-react';

const POPULAR_GENRES = [
  { id: '', name: 'Tất cả thể loại' },
  { id: '19', name: 'Hành động (Action)' },
  { id: '21', name: 'Phiêu lưu (Adventure)' },
  { id: '122', name: 'Nhập vai (RPG)' },
  { id: '9', name: 'Chiến thuật (Strategy)' },
  { id: '599', name: 'Mô phỏng (Simulation)' },
  { id: '492', name: 'Độc lập (Indie)' },
  { id: '701', name: 'Thể thao (Sports)' },
  { id: '3859', name: 'Chơi mạng (Multiplayer)' }
];

function App() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState('popular');
  const [minDiscount, setMinDiscount] = useState(0);
  const [maxPrice, setMaxPrice] = useState(Infinity);
  const [selectedPlatforms, setSelectedPlatforms] = useState([]);
  const [selectedGenre, setSelectedGenre] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [cacheStatus, setCacheStatus] = useState({ lastUpdated: null, isUpdating: false });
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Modal Game Details States
  const [selectedAppId, setSelectedAppId] = useState(null);
  const [details, setDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState(null);
  const [activeScreenshot, setActiveScreenshot] = useState(0);

  // Debounce search term
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 500);

    return () => clearTimeout(timer);
  }, [search]);

  // Reset page when search or filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, sort, minDiscount, maxPrice, selectedPlatforms, selectedGenre]);

  // ESC key to close modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedAppId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchGames = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    if (forceRefresh) setIsRefreshing(true);

    try {
      let url = `/api/sales?page=${page}&limit=24&sort=${sort}&minDiscount=${minDiscount}`;
      
      if (debouncedSearch) {
        url += `&search=${encodeURIComponent(debouncedSearch)}`;
      }
      if (maxPrice !== Infinity) {
        url += `&maxPrice=${maxPrice}`;
      }
      if (selectedPlatforms.length > 0) {
        url += `&platforms=${selectedPlatforms.join(',')}`;
      }
      if (selectedGenre) {
        url += `&tag=${selectedGenre}`;
      }
      if (forceRefresh) {
        url += `&refresh=true`;
      }

      const response = await fetch(url);
      if (!response.ok) {
        const errJson = await response.json();
        throw new Error(errJson.error || 'Không thể lấy dữ liệu từ server');
      }

      const result = await response.json();
      setGames(result.data);
      setTotalPages(result.pagination.totalPages);
      setTotalCount(result.pagination.totalCount);
      setCacheStatus({
        lastUpdated: result.cache.lastUpdated,
        isUpdating: result.cache.isUpdating
      });
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  // Fetch games when query dependencies change
  useEffect(() => {
    fetchGames();
  }, [page, debouncedSearch, sort, minDiscount, maxPrice, selectedPlatforms, selectedGenre]);

  // Fetch details when selectedAppId changes
  useEffect(() => {
    if (!selectedAppId) {
      setDetails(null);
      return;
    }

    const fetchDetails = async () => {
      setLoadingDetails(true);
      setDetailsError(null);
      setActiveScreenshot(0);
      try {
        const res = await fetch(`/api/game/${selectedAppId}`);
        if (!res.ok) {
          throw new Error('Không thể tải chi tiết game');
        }
        const json = await res.json();
        setDetails(json);
      } catch (err) {
        setDetailsError(err.message);
      } finally {
        setLoadingDetails(false);
      }
    };

    fetchDetails();
  }, [selectedAppId]);

  const handleRefresh = () => {
    fetchGames(true);
  };

  const togglePlatform = (platform) => {
    if (selectedPlatforms.includes(platform)) {
      setSelectedPlatforms(selectedPlatforms.filter(p => p !== platform));
    } else {
      setSelectedPlatforms([...selectedPlatforms, platform]);
    }
  };

  // Format time since cache update
  const getCacheTimeText = (isoString) => {
    if (!isoString) return 'Không khả dụng';
    const date = new Date(isoString);
    const diffMs = new Date() - date;
    const diffMins = Math.floor(diffMs / 1000 / 60);

    if (diffMins < 1) return 'Vừa mới cập nhật';
    return `Cập nhật ${diffMins} phút trước`;
  };

  // Render Platform Icon
  const renderPlatformIcon = (platform) => {
    switch (platform) {
      case 'win':
        return <Monitor className="w-4 h-4" title="Windows" />;
      case 'mac':
        return <Apple className="w-4 h-4" title="macOS" />;
      case 'linux':
        return <Terminal className="w-4 h-4" title="Linux" />;
      default:
        return null;
    }
  };

  // Translate Review Score class to text
  const getReviewLabel = (score) => {
    switch (score) {
      case 'positive':
        return 'Tích cực';
      case 'mixed':
        return 'Hỗn hợp';
      case 'negative':
        return 'Tiêu cực';
      default:
        return 'Chưa có đánh giá';
    }
  };

  // Generate page numbers array for pagination UI
  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      
      let start = Math.max(2, page - 1);
      let end = Math.min(totalPages - 1, page + 1);

      if (page <= 2) {
        end = 4;
      } else if (page >= totalPages - 1) {
        start = totalPages - 3;
      }

      if (start > 2) pages.push('...');
      
      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (end < totalPages - 1) pages.push('...');
      
      pages.push(totalPages);
    }

    return pages;
  };

  return (
    <div className="app-container">
      {/* App Header */}
      <header className="app-header">
        <div className="brand-section">
          <div>
            <a href="/" className="brand-logo">
              <Flame className="w-10 h-10" />
              <h1 className="brand-title">Săn Deal Steam</h1>
            </a>
            <p className="brand-subtitle">
              <span></span> Cập nhật các game đang giảm giá sâu tại cửa hàng Steam Việt Nam (VND)
            </p>
          </div>

          <div className="cache-info">
            <div className="cache-status-indicator">
              <span className={`indicator-dot ${cacheStatus.isUpdating || isRefreshing ? 'updating' : ''}`}></span>
              <span>
                {cacheStatus.isUpdating || isRefreshing 
                  ? 'Đang làm mới dữ liệu...' 
                  : getCacheTimeText(cacheStatus.lastUpdated)}
              </span>
            </div>
            <button 
              onClick={handleRefresh} 
              disabled={cacheStatus.isUpdating || isRefreshing}
              className="btn-refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cacheStatus.isUpdating || isRefreshing ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
          </div>
        </div>
      </header>

      {/* Control Panel */}
      <section className="controls-panel">
        <div className="search-and-sort">
          <div className="search-wrapper">
            <Search className="search-icon w-5 h-5" />
            <input
              type="text"
              placeholder="Tìm kiếm game đang giảm giá..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="search-input"
            />
          </div>

          <div className="select-wrapper">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="sort-select"
            >
              <option value="popular">Nổi bật (Mặc định)</option>
              <option value="price_asc">Giá: Thấp đến Cao</option>
              <option value="price_desc">Giá: Cao đến Thấp</option>
              <option value="discount_desc">Mức giảm: Cao đến Thấp</option>
            </select>
            <ChevronDown className="select-arrow w-5 h-5" />
          </div>
        </div>

        <div className="filters-wrapper">
          {/* Discount filter */}
          <div className="filter-group">
            <label className="filter-label">Mức giảm giá tối thiểu</label>
            <div className="filter-presets">
              <button 
                onClick={() => setMinDiscount(0)} 
                className={`preset-badge ${minDiscount === 0 ? 'active' : ''}`}
              >
                Tất cả
              </button>
              <button 
                onClick={() => setMinDiscount(25)} 
                className={`preset-badge ${minDiscount === 25 ? 'active' : ''}`}
              >
                25%+
              </button>
              <button 
                onClick={() => setMinDiscount(50)} 
                className={`preset-badge ${minDiscount === 50 ? 'active' : ''}`}
              >
                50%+
              </button>
              <button 
                onClick={() => setMinDiscount(75)} 
                className={`preset-badge ${minDiscount === 75 ? 'active' : ''}`}
              >
                75%+
              </button>
            </div>
          </div>

          {/* Price filter */}
          <div className="filter-group">
            <label className="filter-label">Giá tối đa (VND)</label>
            <div className="filter-presets">
              <button 
                onClick={() => setMaxPrice(Infinity)} 
                className={`preset-badge ${maxPrice === Infinity ? 'active' : ''}`}
              >
                Tất cả
              </button>
              <button 
                onClick={() => setMaxPrice(100000)} 
                className={`preset-badge ${maxPrice === 100000 ? 'active' : ''}`}
              >
                Dưới 100k
              </button>
              <button 
                onClick={() => setMaxPrice(200000)} 
                className={`preset-badge ${maxPrice === 200000 ? 'active' : ''}`}
              >
                Dưới 200k
              </button>
              <button 
                onClick={() => setMaxPrice(500000)} 
                className={`preset-badge ${maxPrice === 500000 ? 'active' : ''}`}
              >
                Dưới 500k
              </button>
            </div>
          </div>

          {/* Genre Filter */}
          <div className="filter-group">
            <label className="filter-label">Thể loại game</label>
            <div className="select-wrapper" style={{ minWidth: 'auto' }}>
              <select
                value={selectedGenre}
                onChange={(e) => setSelectedGenre(e.target.value)}
                className="sort-select"
                style={{ padding: '0.65rem 2.5rem 0.65rem 1rem', fontSize: '0.9rem' }}
              >
                {POPULAR_GENRES.map(genre => (
                  <option key={genre.id} value={genre.id}>{genre.name}</option>
                ))}
              </select>
              <ChevronDown className="select-arrow w-4 h-4" />
            </div>
          </div>

          {/* Platform Filter */}
          <div className="filter-group">
            <label className="filter-label">Hệ điều hành</label>
            <div className="platforms-list">
              <button 
                onClick={() => togglePlatform('win')}
                className={`platform-checkbox-btn ${selectedPlatforms.includes('win') ? 'active' : ''}`}
                style={{ padding: '0.6rem 0.5rem', fontSize: '0.85rem' }}
              >
                <Monitor className="w-4 h-4" />
                Windows
              </button>
              <button 
                onClick={() => togglePlatform('mac')}
                className={`platform-checkbox-btn ${selectedPlatforms.includes('mac') ? 'active' : ''}`}
                style={{ padding: '0.6rem 0.5rem', fontSize: '0.85rem' }}
              >
                <Apple className="w-4 h-4" />
                macOS
              </button>
              <button 
                onClick={() => togglePlatform('linux')}
                className={`platform-checkbox-btn ${selectedPlatforms.includes('linux') ? 'active' : ''}`}
                style={{ padding: '0.6rem 0.5rem', fontSize: '0.85rem' }}
              >
                <Terminal className="w-4 h-4" />
                Linux
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main style={{ minHeight: '400px' }}>
        {loading ? (
          /* Loading Skeletons */
          <div className="games-grid">
            {[...Array(12)].map((_, idx) => (
              <div key={idx} className="skeleton-card">
                <div className="skeleton-image skeleton-pulse" />
                <div className="skeleton-content">
                  <div className="skeleton-title skeleton-pulse" />
                  <div className="skeleton-meta skeleton-pulse" />
                  <div className="skeleton-price skeleton-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          /* Error State */
          <div className="feedback-box">
            <div className="feedback-icon">
              <Info className="w-16 h-16 text-red-500" />
            </div>
            <h3 className="feedback-title">Lỗi tải dữ liệu</h3>
            <p className="feedback-desc">{error}</p>
            <button onClick={() => fetchGames()} className="btn-retry">
              Thử lại
            </button>
          </div>
        ) : games.length === 0 ? (
          /* Empty State */
          <div className="feedback-box">
            <div className="feedback-icon">
              <Frown className="w-16 h-16 text-gray-500" />
            </div>
            <h3 className="feedback-title">Không tìm thấy deal nào</h3>
            <p className="feedback-desc">
              Không tìm thấy game nào giảm giá khớp với bộ lọc hiện tại của bạn. Thử thay đổi từ khóa hoặc bộ lọc xem sao!
            </p>
          </div>
        ) : (
          /* Games Grid */
          <div className="games-grid">
            {games.map((game) => (
              <div 
                key={game.id} 
                className="game-card" 
                onClick={() => setSelectedAppId(game.id)}
                style={{ cursor: 'pointer' }}
              >
                <div className="game-capsule-wrapper">
                  <img 
                    src={game.capsule} 
                    alt={game.title} 
                    className="game-capsule"
                    loading="lazy"
                  />
                  {game.discountPct > 0 && (
                    <div className="discount-badge-overlay">
                      -{game.discountPct}%
                    </div>
                  )}
                </div>

                <div className="game-info-container">
                  <div className="game-title-row">
                    <h3 className="game-title" title={game.title}>
                      {game.title}
                    </h3>
                  </div>

                  <div className="game-meta-row">
                    <span className="game-release-date">
                      {game.releaseDate || 'N/A'}
                    </span>
                    
                    {game.reviewScore && (
                      <div className="game-rating-wrapper">
                        <span className={`game-rating-badge ${game.reviewScore}`}>
                          {getReviewLabel(game.reviewScore)}
                        </span>
                        {game.reviewTooltip && (
                          <div className="tooltip-content" onClick={(e) => e.stopPropagation()}>
                            {game.reviewTooltip}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="game-pricing-row">
                    <div className="price-details">
                      {game.discountPct > 0 && (
                        <span className="price-original">
                          {game.originalPrice}
                        </span>
                      )}
                      <span className="price-final">
                        {game.finalPrice}
                      </span>
                    </div>

                    <div className="game-actions">
                      <a 
                        href={game.url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="btn-steam-link"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Steam <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Pagination */}
      {!loading && !error && games.length > 0 && totalPages > 1 && (
        <nav className="pagination-container" aria-label="Pagination">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="pagination-btn"
            aria-label="Trang trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {getPageNumbers().map((pageNum, idx) => (
            pageNum === '...' ? (
              <span key={`dots-${idx}`} className="pagination-dots">...</span>
            ) : (
              <button
                key={pageNum}
                onClick={() => setPage(pageNum)}
                className={`pagination-btn ${page === pageNum ? 'active' : ''}`}
              >
                {pageNum}
              </button>
            )
          ))}

          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="pagination-btn"
            aria-label="Trang sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </nav>
      )}

      {/* Game Details Modal */}
      {selectedAppId && (
        <div className="modal-overlay" onClick={() => setSelectedAppId(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-btn" onClick={() => setSelectedAppId(null)}>
              X
            </button>

            {loadingDetails ? (
              <div className="modal-loading-box">
                <div className="modal-loading-spinner"></div>
                <span>Đang tải thông tin game...</span>
              </div>
            ) : detailsError ? (
              <div className="feedback-box" style={{ border: 'none', boxShadow: 'none' }}>
                <div className="feedback-icon">
                  <Info className="w-16 h-16 text-red-500" />
                </div>
                <h3 className="feedback-title">Lỗi tải chi tiết</h3>
                <p className="feedback-desc">{detailsError}</p>
                <button onClick={() => setSelectedAppId(selectedAppId)} className="btn-retry">
                  Thử lại
                </button>
              </div>
            ) : details ? (
              <div className="modal-body">
                {/* Main Column */}
                <div className="modal-main-col">
                  {/* Screenshots gallery */}
                  {details.screenshots && details.screenshots.length > 0 && (
                    <div className="gallery-container">
                      <div className="gallery-main-view">
                        <img 
                          src={details.screenshots[activeScreenshot].path_full} 
                          alt="Game screenshot" 
                          className="gallery-main-image"
                        />
                        {details.screenshots.length > 1 && (
                          <>
                            <button 
                              className="gallery-nav-btn prev"
                              onClick={() => setActiveScreenshot(idx => (idx - 1 + details.screenshots.length) % details.screenshots.length)}
                            >
                              <ChevronLeft />
                            </button>
                            <button 
                              className="gallery-nav-btn next"
                              onClick={() => setActiveScreenshot(idx => (idx + 1) % details.screenshots.length)}
                            >
                              <ChevronRight />
                            </button>
                          </>
                        )}
                      </div>
                      
                      <div className="gallery-thumbnails">
                        {details.screenshots.map((s, idx) => (
                          <div 
                            key={s.id} 
                            onClick={() => setActiveScreenshot(idx)}
                            className={`thumbnail-item ${activeScreenshot === idx ? 'active' : ''}`}
                          >
                            <img src={s.path_thumbnail} alt="thumbnail" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Description */}
                  <div className="game-description-section">
                    <h4 className="game-desc-title">Giới thiệu game</h4>
                    <div 
                      className="game-desc-content"
                      dangerouslySetInnerHTML={{ __html: details.about_the_game || details.detailed_description || details.short_description }}
                    />
                  </div>

                  {/* PC Requirements */}
                  {details.pc_requirements && details.pc_requirements.minimum && (
                    <div className="requirements-container">
                      <h4 className="requirements-title">Cấu hình PC tối thiểu</h4>
                      <div 
                        className="requirements-body"
                        dangerouslySetInnerHTML={{ __html: details.pc_requirements.minimum }}
                      />
                    </div>
                  )}
                </div>

                {/* Sidebar Column */}
                <div className="modal-side-col">
                  <div className="side-meta-header">
                    <h2 className="side-game-name">{details.name}</h2>
                    <span className="brand-subtitle" style={{ fontSize: '0.8rem' }}>
                      AppID: {details.id}
                    </span>
                  </div>

                  {/* Price and buy section */}
                  {details.price_overview && (
                    <div className="side-price-section">
                      <div className="side-price-row">
                        {details.price_overview.discount_percent > 0 && (
                          <span className="side-price-discount">
                            -{details.price_overview.discount_percent}%
                          </span>
                        )}
                        <div className="side-price-details">
                          {details.price_overview.discount_percent > 0 && (
                            <span className="side-price-original">
                              {details.price_overview.initial_formatted}
                            </span>
                          )}
                          <span className="side-price-final">
                            {details.price_overview.final_formatted}
                          </span>
                        </div>
                      </div>
                      
                      <a 
                        href={`https://store.steampowered.com/app/${details.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-buy-steam"
                      >
                        Mua trên Steam <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  )}

                  {/* Metadata fields */}
                  <div className="meta-info-list">
                    <div className="meta-info-item">
                      <span className="label">Phát hành:</span>
                      <span className="value">{details.release_date?.date || 'Chưa rõ'}</span>
                    </div>
                    {details.developers.length > 0 && (
                      <div className="meta-info-item">
                        <span className="label">Phát triển:</span>
                        <span className="value">{details.developers.join(', ')}</span>
                      </div>
                    )}
                    {details.publishers.length > 0 && (
                      <div className="meta-info-item">
                        <span className="label">Nhà phát hành:</span>
                        <span className="value">{details.publishers.join(', ')}</span>
                      </div>
                    )}
                    {details.platforms && (
                      <div className="meta-info-item">
                        <span className="label">Hỗ trợ:</span>
                        <span className="value" style={{ display: 'flex', gap: '0.3rem', justifyContent: 'flex-end', color: 'var(--text-muted)' }}>
                          {details.platforms.windows && <Monitor className="w-3.5 h-3.5" title="Windows" />}
                          {details.platforms.mac && <Apple className="w-3.5 h-3.5" title="macOS" />}
                          {details.platforms.linux && <Terminal className="w-3.5 h-3.5" title="Linux" />}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Categories & Genres */}
                  {details.genres && details.genres.length > 0 && (
                    <div className="side-tags-group">
                      <span className="side-tags-title">Thể loại</span>
                      <div className="side-tags-list">
                        {details.genres.map(g => (
                          <span key={g.id} className="tag-pill genre">{g.description}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {details.categories && details.categories.length > 0 && (
                    <div className="side-tags-group">
                      <span className="side-tags-title">Tính năng</span>
                      <div className="side-tags-list">
                        {details.categories.map(c => (
                          <span key={c.id} className="tag-pill category">{c.description}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
