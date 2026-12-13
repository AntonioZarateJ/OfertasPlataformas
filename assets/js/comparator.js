        let modalController = null;
        let modalGeneration = 0;
        const modalLoadingTemplate = modalLoading.innerHTML;
        async function openAnalyticalModal(dealItem) {
            if(dealItem.gameID)return openRegionalPCComparison(dealItem);
            dealItem = {...dealItem};
            modalController?.abort();
            const controller = new AbortController();
            modalController = controller;
            const generation = ++modalGeneration;
            modalLoading.innerHTML = modalLoadingTemplate;
            activeModalDealContext = dealItem;
            activeModalGameData = null;
            document.getElementById('pcEditions')?.remove();document.querySelector('#pcPriceGoal .email-alert-control')?.remove();emailAlertContexts.delete(document.getElementById('pcPriceGoal'));
            analyticsModal.dataset.platform='pc';


            const steamId = dealItem.steamAppID;

            setGameArtwork(modalHeaderImg,dealItem);
            setGameArtwork(modalCoverImg,dealItem);
            modalGameTitle.textContent = dealItem.title || 'Cargando...';
            syncModalWishlistAndAlertUI(dealItem);
            document.getElementById('regionalSteamQuote')?.remove();
            const regionalQuote = document.createElement('p');
            regionalQuote.id = 'regionalSteamQuote';
            regionalQuote.className = 'text-sm text-emerald-300 p-3';
            modalGameTitle.parentElement.appendChild(regionalQuote);
            if (steamId)void showSteamRegionalPrice(regionalQuote, steamId);
            void loadPCEditions(dealItem,controller.signal,generation);

            if (steamId) {
                modalSteamDirectBtn.href = `${STEAM_APP_URL}${steamId}`;
                modalSteamDirectBtn.classList.remove('hidden-el');
                modalProtonDbBtn.href = `https://www.protondb.com/app/${steamId}`;
                modalProtonDbBtn.classList.remove('hidden-el');
            } else {
                modalSteamDirectBtn.classList.add('hidden-el');
                modalProtonDbBtn.href = `https://www.protondb.com/search?q=${encodeURIComponent(dealItem.title || '')}`;
                modalProtonDbBtn.classList.remove('hidden-el');
            }

            modalBadgesRow.innerHTML = '';
            if (Number(dealItem.steamRatingPercent)>0) {
                modalBadgesRow.innerHTML += `<span class="bg-sky-500/20 text-sky-300 border border-sky-400/40 text-[11px] font-bold px-2 py-0.5 rounded">👍 ${escapeHTML(dealItem.steamRatingPercent)}% en Steam</span>`;
            }
            if (dealItem.metacriticScore && parseInt(dealItem.metacriticScore) > 0) {
                modalBadgesRow.innerHTML += `<span class="bg-amber-400 text-gray-950 font-black text-[11px] px-2 py-0.5 rounded">Metacritic ${escapeHTML(dealItem.metacriticScore)}</span>`;
            }


            analyticsModal.classList.remove('hidden-el');
            modalLoading.classList.remove('hidden-el');
            modalDataContent.classList.add('hidden-el');

            try {
                if (!dealItem.gameID) throw new Error('Juego sin identificador');
                const gameData = await requestJSON(`${GAMES_API}?id=${encodeURIComponent(dealItem.gameID)}&region=${currentRegion}`, { signal: controller.signal });
                if (generation !== modalGeneration) return;
                if (!gameData || !Array.isArray(gameData.deals)) throw new Error('Respuesta inválida');
                activeModalGameData = gameData;
                if(gameData.info?.thumb){setGameArtwork(modalHeaderImg,{...dealItem,thumb:gameData.info.thumb});setGameArtwork(modalCoverImg,{...dealItem,thumb:gameData.info.thumb});}

                modalLoading.classList.add('hidden-el');
                modalDataContent.classList.remove('hidden-el');
                renderModalAnalyticsContent(gameData, dealItem);
                const native=String(dealItem.storeID)==='1'&&dealItem.steamAppID&&currentCurrency===purchaseRegions[currentRegion][1];
                const product={platform:'pc',region:currentRegion,id:String(native?dealItem.steamAppID:dealItem.gameID),title:dealItem.title,store:native?'Steam':(storesMap[dealItem.storeID]?.name||'Tienda '+dealItem.storeID),currency:native?currentCurrency:'USD',source:native?'steam':'cheapshark',storeID:String(dealItem.storeID||'1')};
                void attachEmailAlert(document.getElementById('pcPriceGoal'),product,()=>Number(document.getElementById('modalTargetPriceInput').value)/(native?1:exchangeRates[currentCurrency]||1));
            } catch (e) {
                if (controller.signal.aborted || generation !== modalGeneration) return;
                modalLoading.innerHTML = `<p class="comparison-note" data-detail-error>No se pudo obtener el desglose de todas las tiendas. Mostramos las versiones que podamos confirmar.</p>`;
                const versions=document.getElementById('pcEditions');if(versions)modalLoading.appendChild(versions);
            }
        }

        function renderModalAnalyticsContent(gameData,dealContext){
            document.querySelectorAll('.modal-currency-label').forEach(el=>el.textContent=currentCurrency);
            const history=Number(gameData.cheapestPriceEver?.price);
            historicalLowBanner.className='comparison-note';
            historicalLowBanner.textContent=Number.isFinite(history)&&history>=0?'Mínimo registrado por CheapShark: '+formatPrice(history,true)+' · referencia histórica en USD.':'Sin mínimo histórico confirmado.';
            priceComparisonBars.replaceChildren();
            renderPCOffers(gameData,dealContext);
            if(dealContext.steamAppID)void steamRegionalPrice(dealContext.steamAppID).then(quote=>{if(quote&&activeModalGameData===gameData&&!analyticsModal.classList.contains('hidden-el'))renderPCOffers(gameData,dealContext);});
            const favoriteOffer=wishlistPCOffer(userWishlist[String(dealContext.gameID)]||dealContext,gameData.deals||[]);
            if(favoriteOffer){Object.assign(dealContext,{salePrice:favoriteOffer.price,normalPrice:favoriteOffer.retailPrice,storeID:favoriteOffer.storeID,dealID:favoriteOffer.dealID,savings:favoriteOffer.savings});updateSavedPrices([dealContext]);}
            syncModalWishlistAndAlertUI(dealContext);
        }

        function closeAnalyticsModal() {
            modalController?.abort();
            modalGeneration++;
            analyticsModal.classList.add('hidden-el');
        }
        closeAnalyticsModalBtn.addEventListener('click', closeAnalyticsModal);
        analyticsModal.addEventListener('click', (e) => {
            if (e.target === analyticsModal) closeAnalyticsModal();
        });

        function showLoader(msg) {
            loadingText.textContent = catalogLoadingMessage();
            loadingState.classList.toggle('hidden-el', isLoadingMore);
            gamesGrid.classList.toggle('hidden-el',!gamesGrid.children.length);
            let mark=document.getElementById('catalogLoadingMark');
            if(!mark){mark=document.createElement('div');mark.id='catalogLoadingMark';mark.className='catalog-loading-mark';loadingState.prepend(mark);}
            mark.dataset.loadingLogo = ''; mark.setAttribute('aria-hidden', 'true');
            beginCatalogLoading();
        }

        function hideLoader() {
            finishCatalogLoading();
            loadingState.classList.add('hidden-el');
            gamesGrid.classList.remove('hidden-el');
        }


async function loadPCEditions(game,signal,generation){
 const panel=document.createElement('section');panel.id='pcEditions';panel.className='game-editions';panel.innerHTML='<h3>Versiones y paquetes de PC</h3><p class="comparison-note">Consultando versiones en Steam…</p>';modalDataContent.append(panel);orderPCModalSections();
 const region=currentRegion,[regionName,currency]=purchaseRegions[region];
 try{
  const data=await requestJSON((game.steamAppID?'/api/pc-editions?'+new URLSearchParams({appid:String(game.steamAppID),region}):'/api/pc-search?'+new URLSearchParams({q:game.title,region})),{signal,timeout:18000});
  if(!game.steamAppID)data.editions=(data.items||[]).map(q=>({...q,selected:false}));
  if(signal.aborted||generation!==modalGeneration)return;
  if(data.image){game.artwork=data.image;setGameArtwork(modalHeaderImg,game);setGameArtwork(modalCoverImg,game);}
  const editions=data.editions||[];
  panel.innerHTML='<h3><i class="fa-solid fa-layer-group"></i> Versiones y paquetes de PC</h3>'+pcEditionGroups(editions)+'<p class="comparison-note">'+escapeHTML(data.coverage||'Solo versiones confirmadas en esta consulta.')+'</p>'+
   addOnSection(data.addOns)+
   observedPriceHistories(editions,regionName,{currency,regionCode:region});
  addPCEditionOrder(panel);
  panel.querySelectorAll('.edition-cover').forEach(img=>setGameArtwork(img,{image:img.src,imageAlternatives:JSON.parse(img.dataset.imageAlternatives),title:img.closest('article').querySelector('h4').textContent}));
  if(Number.isInteger(data.addOnsNext)) {
   let section=panel.querySelector('.game-addons');
   if(!section) {
    section=document.createElement('section');section.className='game-addons';
    section.innerHTML='<h3>Complementos</h3><div class="edition-grid"></div>';
    panel.append(section);
   }
   let offset=data.addOnsNext;
   const more=document.createElement('button');
   more.type='button';more.className='console-compare';more.textContent='Cargar más complementos';
   section.append(more);
   more.addEventListener('click',async()=>{
    more.disabled=true;more.textContent='Consultando complementos…';
    try {
     const next=await requestJSON('/api/pc-editions?'+new URLSearchParams({appid:String(game.steamAppID),region,addonOffset:String(offset)}),{signal,timeout:18000});
     if(signal.aborted||generation!==modalGeneration)return;
     const fragment=document.createElement('div');
     fragment.innerHTML=editionGrid(next.addOns||[]);
     const grid=section.querySelector('.edition-grid');
     const known=new Set([...grid.children].map(card=>card.dataset.editionKey));
     const cards=[...fragment.querySelectorAll('.edition-card')].filter(card=>!known.has(card.dataset.editionKey));
     grid.append(...cards);
     for(const card of cards)card.querySelectorAll('.edition-cover').forEach(img=>setGameArtwork(img,{image:img.src,imageAlternatives:JSON.parse(img.dataset.imageAlternatives)}));
     offset=next.addOnsNext;
     more.hidden=!Number.isInteger(offset);
     more.textContent='Cargar más complementos';
    } catch(error) {
     if(!signal.aborted)more.textContent='Reintentar complementos';
    } finally {more.disabled=false;}
   });
  }
  if(modalLoading.querySelector('[data-detail-error]'))modalLoading.appendChild(panel);
 }catch(error){if(!signal.aborted)panel.innerHTML='<h3>Versiones y paquetes de PC</h3><p class="comparison-note">No se pudieron confirmar otras versiones en Steam en esta consulta.</p>';}
}

async function openRegionalPCComparison(item){
 comparisonController?.abort();const controller=new AbortController();comparisonController=controller;
 const modal=document.getElementById('consoleComparison'),content=document.getElementById('consoleComparisonBody'),region=currentRegion;
 document.getElementById('consoleComparisonTitle').textContent=item.title;document.querySelector('.comparison-heading>div>p').textContent='PC · '+purchaseRegions[region][0]+' · COMPARAR PRECIOS';document.querySelector('.comparison-poster')?.remove();document.querySelector('.edition-jump')?.remove();modal.dataset.platform='pc';if(!modal.open)modal.showModal();document.documentElement.classList.add('console-modal-open');content.innerHTML='<p class="comparison-state" role="status">Consultando precios y disponibilidad para tu región…</p>';
 try{const path=productPagePath(item,'pc',region),data=await requestJSON('/api/product-detail?'+new URLSearchParams({path}),{signal:controller.signal,timeout:22000});if(controller.signal.aborted||region!==currentRegion)return;await openConsoleComparison(data.selected,'pc',region,{...data,title:data.selected.title});}
 catch(error){if(!controller.signal.aborted)content.innerHTML='<p class="comparison-state">No pudimos confirmar los precios regionales. Cierra y vuelve a intentarlo.</p>';}
}
