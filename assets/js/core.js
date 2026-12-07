
        const DEALS_API = "/api/deals";
        let pcDirectMode=false;
        const GAMES_API = "/api/games";
        const STORES_API = "/api/stores";
        const EXCHANGE_API = "/api/exchange-rates";
        const GAMERPOWER_API = "/api/giveaways";
        const STEAM_APP_URL = "https://store.steampowered.com/app/";
        const STEAM_HEADER_IMG = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/";
        const CHEAPSHARK_REDIRECT = "https://www.cheapshark.com/redirect?dealID=";


        const FALLBACK_RATES = {
            USD: 1,
            MXN: 19.85,
            EUR: 0.92,
            GBP: 0.79,
            ARS: 985.50,
            COP: 4180.00,
            CLP: 945.00,
            BRL: 5.65,
            JPY: 152.40
        };

        const CURRENCY_CONFIG = {
            MXN: { locale: 'es-MX', decimals: 2 },
            USD: { locale: 'en-US', decimals: 2 },
            EUR: { locale: 'es-ES', decimals: 2 },
            GBP: { locale: 'en-GB', decimals: 2 },
            ARS: { locale: 'es-AR', decimals: 2 },
            COP: { locale: 'es-CO', decimals: 0 },
            CLP: { locale: 'es-CL', decimals: 0 },
            BRL: { locale: 'pt-BR', decimals: 2 },
            JPY: { locale: 'ja-JP', decimals: 0 }
        };


        let exchangeRates = { ...FALLBACK_RATES };
        let currentCurrency = 'MXN';
        let storesMap = {};
        let activeChip = 'top';
        let activeEcosystem = 'pc';
        let currentDeals = [];
        let allFreeGamesCache = [];
        let activeFreePlatform = 'all';
        let currentPage = 0;
        let isLoadingMore = false;
        let currentSearchQuery = '';
        let activeModalGameData = null;
        let activeModalDealContext = null;


        const WISHLIST_STORAGE_KEY = 'steampulse_wishlist_v3';
        let userWishlist = Object.create(null);


        const ECOSYSTEM_META = {
            pc: {
                name: 'PC (Steam / Epic)',
                shortBadge: 'PC Digital',
                icon: 'fa-brands fa-steam',
                colorClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
                searchSuffix: 'Steam PC'
            },
            xbox: {
                name: 'Xbox Series X|S / One',
                shortBadge: 'Xbox Key',
                icon: 'fa-brands fa-xbox',
                colorClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
                searchSuffix: 'Xbox Live Key'
            },
            ps: {
                name: 'PlayStation 5 / PS4',
                shortBadge: 'PSN Key',
                icon: 'fa-brands fa-playstation',
                colorClass: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
                searchSuffix: 'PSN PlayStation'
            },
            switch: {
                name: 'Nintendo Switch',
                shortBadge: 'Switch eShop',
                icon: 'fa-solid fa-gamepad',
                colorClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
                searchSuffix: 'Nintendo Switch'
            }
        };


        const SUBSCRIPTION_HINTS = [
            'halo', 'forza', 'gears', 'doom', 'fallout', 'skyrim', 'starfield', 'sea of thieves',
            'age of empires', 'psychonauts', 'dishonored', 'wolfenstein', 'prey', 'fable',
            'persona', 'yakuza', 'like a dragon', 'resident evil', 'assassin', 'far cry', 'battlefield',
            'mass effect', 'dead space', 'star wars', 'dirt', 'f1', 'fifa', 'ea sports', 'minecraft'
        ];

        function checkSubscriptionHint(title = '') {
            const lower = title.toLowerCase();
            return SUBSCRIPTION_HINTS.some(k => lower.includes(k));
        }


        let queryConfig = {
            onSale: '1',
            minDiscount: 0,
            steamRating: 0,
            maxPriceUsd: 50,
            onlyAAA: false,
            sortBy: 'DealRating'
        };


        const currencySelect = document.getElementById('currencySelect');
        const sortSelect = document.getElementById('sortSelect');
        const sortContainer = document.getElementById('sortContainer');
        const exchangeRateBadge = document.getElementById('exchangeRateBadge');
        const liveCurrencyNotice = document.getElementById('liveCurrencyNotice');
        const noticeCurrencyCode = document.getElementById('noticeCurrencyCode');


        const toggleFineTuneBtn = document.getElementById('toggleFineTuneBtn');
        const fineTuneDrawer = document.getElementById('fineTuneDrawer');
        const activeCustomFiltersDot = document.getElementById('activeCustomFiltersDot');
        const drawerDiscountSlider = document.getElementById('drawerDiscountSlider');
        const drawerDiscountLabel = document.getElementById('drawerDiscountLabel');
        const drawerRatingSlider = document.getElementById('drawerRatingSlider');
        const drawerRatingLabel = document.getElementById('drawerRatingLabel');


        const freeGamesSubBar = document.getElementById('freeGamesSubBar');


        const gamesGrid = document.getElementById('gamesGrid');
        const loadingState = document.getElementById('loadingState');
        const loadingText = document.getElementById('loadingText');
        const emptyState = document.getElementById('emptyState');
        const loadMoreContainer = document.getElementById('loadMoreContainer');
        const loadMoreBtn = document.getElementById('loadMoreBtn');
        const paginationInfo = document.getElementById('paginationInfo');
        const catalogHeaderTitle = document.getElementById('catalogHeaderTitle');
        const resultsSummary = document.getElementById('resultsSummary');
        const loadedCountBadge = document.getElementById('loadedCountBadge');
        const modeIconBox = document.getElementById('modeIconBox');
        const activeEcosystemBadge = document.getElementById('activeEcosystemBadge');


        const predictiveSearchInput = document.getElementById('predictiveSearchInput');
        const clearSearchBtn = document.getElementById('clearSearchBtn');
        const searchDropdown = document.getElementById('searchDropdown');
        const searchDropdownContent = document.getElementById('searchDropdownContent');


        const analyticsModal = document.getElementById('analyticsModal');
        const closeAnalyticsModalBtn = document.getElementById('closeAnalyticsModalBtn');
        const modalLoading = document.getElementById('modalLoading');
        const modalDataContent = document.getElementById('modalDataContent');
        const modalHeaderImg = document.getElementById('modalHeaderImg');
        const modalCoverImg = document.getElementById('modalCoverImg');
        const modalGameTitle = document.getElementById('modalGameTitle');
        const modalBadgesRow = document.getElementById('modalBadgesRow');
        const modalSteamDirectBtn = document.getElementById('modalSteamDirectBtn');
        const modalProtonDbBtn = document.getElementById('modalProtonDbBtn');
        const historicalLowBanner = document.getElementById('historicalLowBanner');
        const priceComparisonBars = document.getElementById('priceComparisonBars');
        const multiStoreList = document.getElementById('multiStoreList');
        const modalStoresCount = document.getElementById('modalStoresCount');
        const officialStoresPanel = document.getElementById('officialStoresPanel');

