
        window.addEventListener('DOMContentLoaded', async () => {
            loadCloudStateFromStorage();
            updateDrawerLabels();
            updateWishlistCountersUI();
            updateExchangeBadge();
            const params = new URLSearchParams(location.search);
            const query = shareText(params.get('buscar'), 100);
            const platform = params.get('plataforma');
            const merchant=merchantData.stores.find(s=>s.storeId===params.get('tienda')&&s.coverage!=='link');
            if(platform==='pc'&&merchant)queryConfig.storeID=merchant.storeId;
            if(params.get('gratis')==='1'&&Object.hasOwn(sharedPlatforms,platform)){selectEcosystem(platform,'','free');freeCategory='subscription';freePlanScope=platform;freePlan=/^(?:gp-(?:pc|ultimate|premium|essential)|ps-(?:essential|extra|deluxe)|nso(?:-expansion)?|prime)$/.test(params.get('plan')||'')?params.get('plan'):'all';renderFreeShelf();}
            else if (query && Object.hasOwn(sharedPlatforms, platform)) selectEcosystem(platform, query);
            else if(Object.hasOwn(sharedPlatforms,platform))selectEcosystem(platform);
            else{showRadarHome(false);if(query){predictiveSearchInput.value=query;void submitHomeSearch(query,{updateURL:false,scroll:false});}}

            void loadExchangeRates();
            void loadStoresCatalog();
            if(params.get('ficha'))void openSharedProduct(params.get('ficha'));
            else if(history.state?.radarReturn)void restoreCatalogReturn();
        });


        async function loadExchangeRates() {
            try {
                const data = await requestJSON(EXCHANGE_API, { ttl: 3600000 });
                if (data && data.rates) {
                    Object.entries(data.rates).forEach(([currency, rate]) => {
                        if (Number.isFinite(rate) && rate > 0) exchangeRates[currency] = rate;
                    });
                }
            } catch (e) {
                console.warn("Usando tasas de respaldo:", e);
            }
            updateExchangeBadge();
            updateDrawerLabels();
            updateAllPricesOnScreen();
            if (!document.getElementById('wishlistDrawerModal').classList.contains('hidden-el')) renderWishlistPurchase();
        }

        async function loadStoresCatalog() {
            try {
                const list = await requestJSON(STORES_API, { ttl: 3600000 });
                if (Array.isArray(list)) {
                    list.forEach(st => {
                        storesMap[st.storeID] = {
                            name: st.storeName,
                            active: st.isActive !== 0,
                            icon: st.images?.icon ? `https://www.cheapshark.com${st.images.icon}` : ''
                        };
                    });
                    renderPCStoreControls();
                    if(analyticsModal.dataset.platform==='pc'&&activeModalGameData&&activeModalDealContext)renderPCOffers(activeModalGameData,activeModalDealContext);
                }
            } catch (e) {
                console.warn("Error cargando catálogo de tiendas:", e);
            }
        }

