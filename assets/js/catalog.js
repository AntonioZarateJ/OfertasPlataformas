let pcFetchSort='DealRating';
let pcStoreIDs=[],pcStoreIndex=0,pcNeedsSeek=true;
let pendingPCDeals=[],pcSourceHasMore=true;
function advancePCStore(){
    pcStoreIDs=[...new Set([...pcStoreIDs,...getPCStoreIDs()])];
    pcStoreIndex++;currentPage=0;pcNeedsSeek=true;
    pcSourceHasMore=pcStoreIndex<pcStoreIDs.length;
}
async function executeCatalogFetch(resetGrid=true){
    if(activeEcosystem!=='pc')return loadConsoleCatalog(resetGrid);
    if(pcDirectMode)return loadConsoleCatalog(resetGrid);
    document.getElementById('pcDirectNotice')?.remove();
    renderPCStoreControls();
    if(resetGrid)void loadPCSearchMatches();
    if(resetGrid)cancelCatalogRequest();
    const generation=catalogGeneration,controller=new AbortController();catalogController=controller;
    const config=structuredClone(queryConfig),query=currentSearchQuery;
    const restricted=config.discountFilter?.mode!=='any'&&!!config.discountFilter;
    const ascending=restricted&&config.discountFilter.max<=50;
    const deadline=Date.now()+45000;let partial=false,failure=null,snapshotAt=0;
    document.getElementById('catalogError').classList.add('hidden-el');catalogNotice();
    if(resetGrid){
        pcFetchSort=canonicalPCSort(config.sortBy);
        currentPage=0;currentDeals=[];pendingPCDeals=[];pcSourceHasMore=true;pcNeedsSeek=true;pcStoreIndex=0;
        pcStoreIDs=getPCStoreIDs();
        gamesGrid.replaceChildren();loadedCountBadge.textContent='0';emptyState.classList.add('hidden-el');
    }
    const target=currentDeals.length+60;
    loadMoreContainer.classList.add('hidden-el');showLoader('Buscando precios y descuentos…');
    const append=()=>{
        const additions=pendingPCDeals.splice(0,Math.max(0,target-currentDeals.length));
        currentDeals.push(...additions);updateSavedPrices(additions);renderStandardGameCards(additions);
        loadedCountBadge.textContent=currentDeals.length;
        if(currentDeals.length)gamesGrid.classList.remove('hidden-el');
    };
    try{
        while(generation===catalogGeneration){
            append();
            if(currentDeals.length>=target||!pcSourceHasMore)break;
            if(Date.now()>=deadline){partial=true;break;}
            if(restricted&&pcNeedsSeek){
                const seek=new URLSearchParams({discount:String(ascending?config.discountFilter.min:config.discountFilter.max),desc:ascending?'1':'0',storeID:pcStoreIDs[pcStoreIndex]||'1'});
                if(query)seek.set('title',pcTitles.familyTitle(query));
                if(config.onSale==='1'||config.discountFilter.min>0)seek.set('onSale','1');
                if(config.steamRating>0)seek.set('steamRating',String(config.steamRating));
                loadingText.textContent=catalogLoadingMessage();
                const position=await catalogJSON('/api/deals-position?'+seek,{signal:controller.signal,timeout:10000,ttl:0,deadline});
                if(generation!==catalogGeneration)return;
                if(position.limited){partial=true;advancePCStore();await catalogPause(700,controller.signal);continue;}
                if(position.pending){await catalogPause(position.slow?2000:1000,controller.signal);continue;}
                if(!Number.isInteger(position.page)||position.page<0)throw Error('Respuesta de paginación inválida');
                currentPage=position.page;pcNeedsSeek=false;
            }
            const params=new URLSearchParams({pageSize:'60',pageNumber:String(currentPage),sortBy:restricted?'Savings':pcFetchSort});
            if(config.storeID && config.storeID!=='all')params.set('storeID',config.storeID);
            if(query)params.set('title',pcTitles.familyTitle(query));
            if(restricted){params.set('desc',ascending?'1':'0');params.set('storeID',pcStoreIDs[pcStoreIndex]||'1');}
            if(config.onSale==='1'||restricted&&config.discountFilter.min>0)params.set('onSale','1');
            if(config.steamRating>0)params.set('steamRating',String(config.steamRating));
            if(config.onlyAAA)params.set('AAA','1');
            let data;
            try{data=await catalogJSON(`${DEALS_API}?${params}`,{signal:controller.signal,deadline});}
            catch(error){if(restricted&&error.status===400){partial=true;advancePCStore();continue;}throw error;}
            if(generation!==catalogGeneration)return;
            if(!Array.isArray(data))throw Error('Respuesta de catálogo inválida');
            snapshotAt=Math.max(snapshotAt,data.snapshotAt||0);
            currentPage++;
            const seen=new Set([...currentDeals,...pendingPCDeals].map(d=>String(d.gameID||d.dealID)));
            for(const game of data){if(data.snapshotAt)game.priceCheckedAt=data.snapshotAt;const key=String(game.gameID||game.dealID);if(!seen.has(key)&&matchesDiscount(game.savings||0,config.discountFilter)){seen.add(key);pendingPCDeals.push(game);}}
            const end=data.length<60||restricted&&data.length&&data.every(d=>ascending?Math.round(Number(d.savings||0))>config.discountFilter.max:Math.round(Number(d.savings||0))<config.discountFilter.min);
            if(end){if(restricted)advancePCStore();else pcSourceHasMore=false;}
            append();
            if(!restricted||currentDeals.length>=target)break;
            await catalogPause(700,controller.signal);
        }
    }catch(error){if(controller.signal.aborted||generation!==catalogGeneration)return;failure=error;partial=true;}
    finally{
        if(generation===catalogGeneration){
            catalogController=null;hideLoader();
            const more=pcSourceHasMore||pendingPCDeals.length>0;
            loadMoreContainer.classList.toggle('hidden-el',!more||!!failure&&!currentDeals.length);
            loadMoreBtn.classList.remove('hidden-el');
            updateCatalogEndStatus(more || partial, currentDeals.length);
            emptyState.classList.toggle('hidden-el',currentDeals.length>0||more||partial);
            paginationInfo.textContent=`Mostrando ${currentDeals.length} juegos${more?' · puedes cargar otros 60':''}`;
            if(currentDeals.length){
                renderSortedPCCatalog();
            }
            if(failure&&!currentDeals.length)showCatalogError(failure.status===429?
                failure.limitSource==='site'?'La página recibió demasiadas consultas seguidas. Espera antes de reintentar.':
                failure.limitSource==='queue'?'Las consultas de PC están ocupadas. Espera un momento para reintentar.':
                'El servicio de precios de PC limitó las consultas. Respetamos la pausa antes de volver a intentarlo; las otras plataformas siguen disponibles.':
                'La tienda sigue sin responder después de varios intentos. Puedes reintentar; no significa que no existan ofertas.',{retryAfter:failure.status===429?failure.retryAfter||30:0});
            else if(snapshotAt)catalogNotice('Mostramos una consulta reciente de las '+new Date(snapshotAt).toLocaleTimeString('es-MX')+'. El proveedor está en pausa; confirma el precio final en la tienda.');
            else if(partial)catalogNotice('Mostramos los precios confirmados. Algunas tiendas no permitieron completar la consulta.');
        }
    }
    if(failure?.status===429&&failure.limitSource==='provider'&&generation===catalogGeneration){pcDirectMode=true;await loadConsoleCatalog(true);}
}

function canonicalPCSort(value){return value==='Deal Rating'?'DealRating':value;}
function renderSortedPCCatalog(){
    const metric={Savings:'savings',Reviews:'steamRatingPercent',Metacritic:'metacriticScore',Release:'releaseDate',DealRating:'dealRating'};
    const order=canonicalPCSort(queryConfig.sortBy),field=metric[order]||'dealRating';
    const key=game=>String(game.gameID||game.dealID||game.title);
    const cards=new Map([...gamesGrid.children].map(card=>[card.dataset.cardId,card]));
    const price=game=>{
        const box=cards.get(key(game))?.querySelector('.price-box');
        return box&&box.dataset.regionalCurrency===currentCurrency?Number(box.dataset.regionalAmount):Number(game.salePrice)*(exchangeRates[currentCurrency]||1);
    };
    currentDeals.sort((a,b)=>order==='Price'?price(a)-price(b):(Number(b[field])||0)-(Number(a[field])||0));

    let cursor=gamesGrid.firstElementChild;
    currentDeals.forEach(game=>{
        const card=cards.get(key(game));
        if(card){if(card!==cursor)gamesGrid.insertBefore(card,cursor);cursor=card.nextElementSibling;}
        else renderStandardGameCards([game]);
    });
    syncCatalogBatchView();
}

        function renderStandardGameCards(games) {
            const fragment=document.createDocumentFragment();
            for(const game of games){
                const id=String(game.gameID||game.dealID||game.title),store=storesMap[game.storeID]?.name||(String(game.storeID)==='1'?'Steam':'Tienda consultada'),discount=Math.round(Number(game.savings)||0);
                const card=document.createElement('article');card.className='steam-card pc-game-card';card.dataset.cardId=id;
                card.innerHTML=`<div class="pc-card-art open-modal-trigger"><img alt="${escapeHTML(game.title)}" loading="lazy"><span class="pc-card-store">${escapeHTML(store)}</span>${discount>0?'<span class="pc-card-discount">−'+discount+'%</span>':''}<button type="button" class="wishlist-card-btn" data-game-id="${escapeHTML(id)}" aria-label="Guardar ${escapeHTML(game.title)}"><i class="${isGameInWishlist(id)?'fa-solid':'fa-regular'} fa-heart"></i></button></div><div class="pc-card-copy">${pcProductBadge({title:game.title})}<h3 class="open-modal-trigger" title="${escapeHTML(game.title)}">${escapeHTML(game.title)}</h3><div class="pc-card-ratings">${Number(game.steamRatingPercent)>0?'<span>👍 '+escapeHTML(game.steamRatingPercent)+'% Steam</span>':''}${Number(game.metacriticScore)>0?'<span>Metacritic '+escapeHTML(game.metacriticScore)+'</span>':''}</div><div class="price-box" data-original-discount="${discount}" data-normal-usd="${escapeHTML(game.normalPrice)}" data-sale-usd="${escapeHTML(game.salePrice)}"><div><span class="uppercase pc-price-label">Referencia USD convertida</span><del class="normal-val">${formatPrice(game.normalPrice,false)}</del></div><strong class="sale-val">${formatPrice(game.salePrice,true)}</strong></div><div class="pc-card-actions"><button type="button" class="open-modal-trigger">Ver precios y ediciones</button><a href="${escapeHTML(game.dealID?dealRedirectURL(game.dealID):safeURL(STEAM_APP_URL+game.steamAppID))}" target="_blank" rel="noopener noreferrer">Tienda ↗</a></div></div>`;
                setGameArtwork(card.querySelector('img'),game);
                card.querySelectorAll('.open-modal-trigger').forEach(el=>el.addEventListener('click',()=>openAnalyticalModal(game)));
                card.querySelector('.wishlist-card-btn').onclick=event=>{event.stopPropagation();toggleGameWishlist(game);};
                const note=document.createElement('p');note.className='pc-card-note';card.append(note);
                if(game.steamAppID&&String(game.storeID)==='1')void showSteamRegionalPrice(note,game.steamAppID);else note.textContent='Referencia convertida · confirma región en la tienda';
                refreshPCPriceLabels(card.querySelector('.price-box'));
                addProductPageLink(card.querySelector('.pc-card-copy'),{...game,store},'pc',currentRegion);fragment.append(card);
            }
            gamesGrid.append(fragment);
            document.dispatchEvent(new CustomEvent('radarplay:catalog',{detail:{platform:'pc',region:currentRegion,items:currentDeals}}));
            updatePCSearchHeading();
        }


        loadMoreBtn.addEventListener('click', async () => {
            if (isLoadingMore || ['free', 'wishlist'].includes(activeChip)) return;
            isLoadingMore = true;
            const generation = catalogGeneration;
            const previousKeys = catalogCardKeys();
            loadMoreBtn.disabled = true;
            try { await executeCatalogFetch(false); }
            finally {
                if (generation === catalogGeneration) {
                    isLoadingMore = false;
                    resetLoadMoreButton();
                    announceCatalogBatch(previousKeys);
                }
            }
        });
