
        function selectEcosystem(ecoKey, query = '', mode = '') {
            if(!Object.hasOwn(ECOSYSTEM_META,ecoKey))return;
            if(typeof leaveRadarHome==='function')leaveRadarHome(ecoKey);
            if (!ECOSYSTEM_META[ecoKey]) return;
            document.getElementById('platformPriceNotice').classList.toggle('hidden-el', ecoKey === 'pc');
            const wasFree=activeChip==='free';
            activeEcosystem = ecoKey;
            clearPCSearchMatches();
            if(ecoKey!=='pc')document.getElementById('pcDirectNotice')?.remove();
            document.getElementById('loadedCountLabel').textContent = 'Juegos listados:';

            document.getElementById('pcStoreBar').classList.toggle('hidden-el', ecoKey !== 'pc');
            document.documentElement.dataset.platform = ecoKey;


            document.querySelectorAll('.plat-pill').forEach(btn => {
                const key = btn.getAttribute('data-ecosystem');
                btn.className = "plat-pill flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold text-gray-300 hover:text-white border border-transparent flex items-center justify-center gap-1.5";
                if (key === ecoKey) {
                    btn.classList.add(`active-${ecoKey}`, 'font-extrabold', 'text-white');
                }
            });


            const meta = ECOSYSTEM_META[ecoKey];
            activeEcosystemBadge.className = `text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${meta.colorClass}`;
            activeEcosystemBadge.innerHTML = `<i class="${meta.icon} mr-1"></i>Modo: ${meta.name}`;

            cancelCatalogRequest();
            cancelSuggestions();
            currentDeals = [];
            currentSearchQuery = '';
            predictiveSearchInput.value='';clearSearchBtn.classList.add('hidden-el');
            gamesGrid.replaceChildren();
            document.getElementById('platformPriceNotice').classList.add('hidden-el');
            document.getElementById('consoleTools').classList.toggle('hidden-el', ecoKey === 'pc');
            document.querySelectorAll('[data-chip]').forEach(button => {
                if (!['top', 'all', 'free'].includes(button.dataset.chip)) button.classList.toggle('hidden-el', ecoKey !== 'pc');
            });
            document.getElementById('toggleFineTuneBtn').classList.toggle('hidden-el', ecoKey !== 'pc');
            fineTuneDrawer.classList.add('hidden-el');
            if (query) {
                predictiveSearchInput.value = query;
                clearSearchBtn.classList.remove('hidden-el');
                searchCatalog(query);
            } else selectSmartChip(mode==='free'||wasFree?'free':'top');
        }


        function resetCatalogHome(){
            resetExplorerInputs();queryConfig.storeID='all';queryConfig.sortBy='DealRating';queryConfig.steamRating=0;queryConfig.discountFilter={mode:'any',min:0,max:100,valid:true};
            for(const [id,value]of [['consoleSource','all'],['consoleOrder','relevance'],['consoleDiscountMode','any'],['drawerDiscountMode','any']])document.getElementById(id).value=value;
            selectSmartChip('top');window.scrollTo({top:0,behavior:'auto'});
        }
        function selectSmartChip(chipKey) {
            clearPCSearchMatches();
            cancelCatalogRequest();
            cancelSuggestions();
            document.getElementById('catalogError').classList.add('hidden-el');
            activeChip = chipKey;
            renderPCStoreControls();
            currentSearchQuery='';predictiveSearchInput.value='';clearSearchBtn.classList.add('hidden-el');
            if (['top','all'].includes(chipKey)) queryConfig.onSale=chipKey==='top'?'1':'0';
            updateScopeNote();
            if (chipKey==='free'){
                document.querySelectorAll('[data-chip]').forEach(button=>{button.classList.toggle('active-free',button.dataset.chip==='free');button.classList.remove('active');});
                activeFreePlatform='all';freeCategory='all';freeVisible=24;freeGamesSubBar.classList.remove('hidden-el');sortContainer.classList.add('hidden-el');fineTuneDrawer.classList.add('hidden-el');document.getElementById('consoleTools').classList.add('hidden-el');
                void loadFreeGamesMode();return;
            }
            document.querySelector('[data-chip=free]').classList.remove('active-free');
            if (activeEcosystem !== 'pc') {
                document.querySelectorAll('[data-chip]').forEach(button => button.classList.toggle('active', button.dataset.chip === chipKey));
                freeGamesSubBar.classList.add('hidden-el');
                sortContainer.classList.add('hidden-el');
                queryConfig.onSale = chipKey === 'all' ? '0' : '1';
                void loadConsoleCatalog();
                return;
            }


            document.querySelectorAll('.smart-chip').forEach(btn => {
                const key = btn.getAttribute('data-chip');
                btn.classList.remove('active', 'active-free');
                if (key === chipKey) {
                    if (chipKey === 'free') {
                        btn.classList.add('active-free');
                    } else {
                        btn.classList.add('active');
                    }
                }
            });


            freeGamesSubBar.classList.add('hidden-el');
            sortContainer.classList.remove('hidden-el');

            if (chipKey === 'top') {
                queryConfig = { ...queryConfig, onSale: '1', minDiscount: 0, maxPriceUsd: 50, onlyAAA: false };
                sortSelect.value = queryConfig.sortBy;
                setHeaderInfo('🔥 Ofertas de PC', 'Juegos con descuento según las fuentes consultadas.', 'fa-fire', 'sky');
            } else if (chipKey === 'all') {
                queryConfig = { ...queryConfig, onSale: '0', minDiscount: 0, maxPriceUsd: 50, onlyAAA: false };
                sortSelect.value = queryConfig.sortBy;
                setHeaderInfo('🌐 Explorador de Todo el Catálogo', 'Mostrando juegos con y sin oferta para comparar precios en todas las tiendas.', 'fa-earth-americas', 'purple');
            } else if (chipKey === 'wishlist') {
                sortContainer.classList.add('hidden-el');
                fineTuneDrawer.classList.add('hidden-el');
                setHeaderInfo('❤️ Mi Wishlist & Alertas Activas', 'Tus juegos guardados. Los precios se actualizan al consultar tu wishlist.', 'fa-heart', 'sky');
                renderWishlistChipMode();
                void refreshWishlistPrices();
                return;
            }

            activeCustomFiltersDot.classList.toggle('hidden-el',(queryConfig.discountFilter?.mode||'any')==='any'&&!queryConfig.steamRating);
            syncSlidersWithConfig();
            executeCatalogFetch(true);
        }

        function renderWishlistChipMode() {
            cancelCatalogRequest();
            hideLoader();
            gamesGrid.innerHTML = '';
            loadMoreContainer.classList.add('hidden-el');
            const savedList = Object.values(userWishlist);
            loadedCountBadge.textContent = savedList.length;

            if (savedList.length === 0) {
                emptyState.classList.remove('hidden-el');
                return;
            }
            emptyState.classList.add('hidden-el');
            renderStandardGameCards(savedList);
        }

        function setHeaderInfo(title, subtitle, iconClass, colorKey) {
            catalogHeaderTitle.textContent = title;
            resultsSummary.textContent = subtitle;

            const colors = {
                sky: 'bg-sky-500/15 border-sky-500/30 text-sky-400',
                emerald: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
                amber: 'bg-amber-500/15 border-amber-500/30 text-amber-400',
                cyan: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400',
                purple: 'bg-purple-500/15 border-purple-500/30 text-purple-400'
            };
            modeIconBox.className = `w-11 h-11 rounded-xl border flex items-center justify-center text-xl ${colors[colorKey] || colors.sky}`;
            modeIconBox.innerHTML = `<i class="${ECOSYSTEM_META[activeEcosystem].icon}"></i>`;
        }

        sortSelect.addEventListener('change', () => {
            queryConfig.sortBy = sortSelect.value;
            if (!['free', 'wishlist'].includes(activeChip)) {
                renderSortedPCCatalog();
            }
        });

