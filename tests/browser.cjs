async function openCatalogFilters(page){if(!await page.locator('#catalogKind').isVisible())await page.locator('#catalogExplorerFilters>summary').click();}
const { chromium, expect } = require('@playwright/test');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {renderNewsPage} = require('../news.cjs');

const root = path.resolve(__dirname, '..');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const game = (id = 1, title = `Juego ${id}`) => ({
    gameID: String(id), dealID: `deal-${id}`, steamAppID: String(id), title,
    thumb: 'https://example.com/game.jpg', salePrice: '10.00', normalPrice: '40.00',
    savings: '75', steamRatingPercent: '90', metacriticScore: '80', storeID: '1'
});
const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (name === '/lista-compartida') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(renderNewsPage(name));
        return;
    }
    const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (error, data) => {
        if (error) { res.writeHead(404).end(); return; }
        res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' })[path.extname(file)] || 'application/octet-stream');
        res.end(data);
    });
});

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}) });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let mode = {};
    const calls = [];
    await page.route('**/*', async route => {
        const request = route.request();
        const u = new URL(request.url());
        if (u.origin === url && !u.pathname.startsWith('/api/')) return route.continue();
        calls.push({ url: u.href, method: request.method() });
        const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data), headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
        if (u.pathname === '/api/catalog-index') return json({error:'Este servidor de prueba usa el catálogo clásico'},404);
        if (u.pathname === '/api/deals') {
            const query = u.searchParams.get('title');
            if (query === 'lento') await sleep(600);
            if (mode.catalogFailure) return json({}, 503);
            if (u.searchParams.get('upperPrice') === '0') return json([{ ...game(99), salePrice: '0.00', savings: '100' }]);
            if (query) return json([game(80, query)]);
            return json(u.searchParams.get('pageNumber') === '0' ? Array.from({ length: 60 }, (_, i) => game(i + 1, i === 0 && mode.malicious ? '<img src=x onerror="window.injected=1">' : `Juego ${i + 1}`)) : [game(61), game(1)]);
        }
        if (u.pathname === '/api/games') {
            if (u.searchParams.has('title')) {
                if (u.searchParams.get('title') === 'lento') await sleep(600);
                return json([{ gameID: '1', external: u.searchParams.get('title'), cheapest: '7', steamAppID: '1' }]);
            }
            if (mode.detailFailure) return json({}, 500);
            const id = u.searchParams.get('id');
            if (id === '900') return json({deals:[{storeID:'2',dealID:'other',price:'1.00',retailPrice:'40'}, {storeID:'1',dealID:'same',price:'7.00',retailPrice:'40'}]});
            if (id === '2' && mode.slowModal) await sleep(500);
            return json({ info: { title: `Juego ${id}` }, cheapestPriceEver: { price: '0.00', date: 1700000000 }, deals: [{ storeID: '1', dealID: 'detail', price: '7.00', retailPrice: '40.00', savings: '82.5' }] });
        }
        if (u.pathname === '/api/console-comparison' && mode.wishlistReview) {
            const platform = u.searchParams.get('platform');
            const region = u.searchParams.get('region');
            const offer = {id:u.searchParams.get('id'), store:u.searchParams.get('store'), kind:'official', currency:'MXN',
                price:{xbox:280,ps:550,switch:0}[platform]};
            return json({platform, region, checkedAt:Date.now(), offers:[{...offer,currency:'USD',price:1},{...offer,id:'different-edition',price:1},offer]});
        }
        if (u.pathname.endsWith('/stores')) { await sleep(mode.auxDelay || 0); return json([{ storeID: '1', storeName: 'Steam', images: { icon: '/icon.png' } }]); }
        if (u.pathname === '/api/exchange-rates') { await sleep(mode.auxDelay || 0); return json({ rates: { USD: 1, MXN: 20, EUR: 0.9, JPY: 150 } }); }
        if (u.hostname.endsWith('firebaseio.com')) {
            if (mode.cloudFailure === request.method()) return json({ error: 'Permission denied' }, 403);
            return json(request.method() === 'GET' ? { items: { '400': { ...game(400), gameID: '400' } } } : {});
        }
        if (u.pathname === '/api/deals-position') return json({page:0});
        if (u.pathname === '/api/giveaways'||u.pathname === '/api/free-to-play') return json([]);
        if (request.resourceType() === 'image') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="460" height="215"><rect width="460" height="215" fill="#163b55"/><text x="30" y="120" fill="white" font-size="28">Prueba SteamPulse</text></svg>' });
        return route.fulfill({ body: '', contentType: 'text/css' });
    });
    const cards = page.locator('#gamesGrid .steam-card');
    const reset = async (options = {}) => {
        mode = options;
        await page.goto(url+'/?plataforma=pc');
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await expect(cards).toHaveCount(60);
    };
    let passed = 0;
    const test = async (name, fn) => { await fn(); passed++; console.log(`PASS ${name}`); };
    try {
        await test('El catálogo carga sin esperar los servicios auxiliares', async () => {
            mode = { auxDelay: 1800 };
            const start = Date.now();
            await page.goto(url+'/?plataforma=pc');
            await expect(cards).toHaveCount(60, { timeout: 1200 });
            assert(Date.now() - start < 1800);
            assert.equal(await page.locator('script[src*="cdn.tailwindcss"]').count(), 0);
            assert.equal(await page.locator('#gamesGrid').evaluate(el => getComputedStyle(el).display), 'grid');
        });
        await test('Paginación sin duplicados y fin de resultados', async () => {
            await page.locator('#loadMoreBtn').click();
            await expect(cards).toHaveCount(61);
            await expect(page.locator('#loadMoreContainer')).toBeHidden();
        });
        await test('Las búsquedas recientes ganan a las respuestas antiguas', async () => {
            await page.locator('#predictiveSearchInput').fill('lento');
            await page.locator('#predictiveSearchInput').press('Enter');
            await page.locator('#predictiveSearchInput').fill('rápido');
            await page.locator('#predictiveSearchInput').press('Enter');
            await expect(cards.locator('h3')).toHaveText('rápido');
            await sleep(700);
            await expect(cards.locator('h3')).toHaveText('rápido');
        });
        await test('Vaciar búsqueda cancela sugerencias pendientes', async () => {
            await page.locator('#predictiveSearchInput').fill('lento');
            await sleep(330);
            await page.locator('#predictiveSearchInput').fill('');
            await sleep(700);
            await expect(page.locator('#searchDropdown')).toBeHidden();
        });
        await test('Cambiar a juegos gratis durante una consulta no restaura el catálogo', async () => {
            await reset();
            await page.locator('#predictiveSearchInput').fill('lento');
            await page.locator('#predictiveSearchInput').press('Enter');
            await page.locator('[data-chip="free"]').click();
            await sleep(700);
            await expect(cards).toHaveCount(0);
            await expect(page.locator('#loadingState')).toBeHidden();
            await expect(page.locator('#gamesGrid .free-card')).toHaveCount(1);
        });
        await test('Wishlist persiste al recargar y el corazón no abre el modal', async () => {
            await reset();
            await cards.first().locator('.wishlist-card-btn').click();
            await expect(page.locator('#navWishlistCount')).toHaveText('1');
            await expect(page.locator('#analyticsModal')).toBeHidden();
            await page.reload();
            await expect(page.locator('#navWishlistCount')).toHaveText('1');
            await expect(cards).toHaveCount(60);
        });
        await test('Alerta, mínimo histórico cero y conversión de divisas', async () => {
            await page.locator('#currencySelect').selectOption('USD');
            await cards.first().locator('.open-modal-trigger').first().click();
            await expect(page.locator('#modalDataContent')).toBeVisible();
            await expect(page.locator('#historicalLowBanner')).not.toContainText('MÍNIMO HISTÓRICO ALCANZADO');
            assert.equal(await page.evaluate(() => formatPrice(0, false)), '$0.00');
            await page.locator('#modalTargetPriceInput').fill('8');
            await page.evaluate(() => saveModalPriceAlert());
            await expect(page.locator('#triggeredAlertsCount')).toHaveText('1');
            await page.locator('#currencySelect').selectOption('MXN');
            await expect(page.locator('#modalTargetPriceInput')).toHaveValue('160.00');
            await page.keyboard.press('Escape');
            await expect(page.locator('#analyticsModal')).toBeHidden();
        });
        await test('El comparador se recupera de errores HTTP y descarta respuestas antiguas', async () => {
            await reset({ detailFailure: true });
            await cards.first().locator('.open-modal-trigger').first().click();
            await expect(page.locator('#modalLoading')).toContainText('No se pudo');
            mode.detailFailure = false;
            await page.keyboard.press('Escape');
            await cards.first().locator('.open-modal-trigger').first().click();
            await expect(page.locator('#modalDataContent')).toBeVisible();
            mode.slowModal = true;
            await page.evaluate(() => { void openAnalyticalModal({ gameID: '2', title: 'Segundo' }); void openAnalyticalModal({ gameID: '3', title: 'Tercero' }); });
            await sleep(600);
            await expect(page.locator('#modalGameTitle')).toHaveText('Tercero');
            assert.equal(await page.evaluate(() => activeModalDealContext.gameID), '3');
            await page.keyboard.press('Escape');
        });
        await test('Errores del catálogo ofrecen reintento y se recuperan', async () => {
            mode.catalogFailure = true;
            await page.evaluate(() => { responseCache.clear(); selectSmartChip('top'); });
            await expect(page.locator('#catalogError')).toBeVisible({timeout:20000});
            await expect(page.locator('#loadingState')).toBeHidden();
            mode.catalogFailure = false;
            await page.locator('#catalogError button').click();
            await expect(cards).toHaveCount(60);
            await expect(page.locator('#catalogError')).toBeHidden();
        });
        await test('Datos externos se muestran como texto sin ejecutar HTML', async () => {
            await reset({ malicious: true });
            assert.equal(await page.evaluate(() => window.injected), undefined);
            assert.equal(await cards.first().locator('h3 img').count(), 0);
            await expect(cards.first().locator('h3')).toContainText('<img');
            assert.equal(await page.evaluate(() => safeURL('javascript:alert(1)')), '');
        });
        await test('El acceso público no expone configuración de Firebase', async () => {
            await reset();
            await page.locator('#userAccountBtn').click();
            await expect(page.locator('#authEmail')).toBeVisible();
            await expect(page.locator('#firebaseDbUrlInput')).toHaveCount(0);
            await page.keyboard.press('Escape');
        });
        await test('Perfil verificado oculta reenvío y permite guardar nombre, avatar y recuperar contraseña', async () => {
            await page.evaluate(() => {
                window.profileTest = { verifications: 0, resets: 0, updates: 0 };
                window.currentAccount = { uid: 'profile-test', email: 'jugador@example.com', displayName: 'Player Uno', emailVerified: true, getIdToken: async () => 'test' };
                accountSDK = { session: {}, auth: {
                    reload: async user => { user.emailVerified = true; },
                    updateProfile: async (user, changes) => { Object.assign(user, changes); window.profileTest.updates++; },
                    sendEmailVerification: async () => { window.profileTest.verifications++; },
                    sendPasswordResetEmail: async (_, email) => { window.profileTest.resets++; window.profileTest.resetEmail = email; }
                } };
                openCloudConfigModal();
            });
            await expect(page.locator('#verifyAccountButton')).toBeHidden();
            await expect(page.locator('#accountVerification')).toContainText('Correo verificado');

            await page.evaluate(async () => { window.currentAccount.emailVerified = false; renderAccount(); await sendAccountVerification(); });
            assert.equal(await page.evaluate(() => window.profileTest.verifications), 0);
            await expect(page.locator('#verifyAccountButton')).toBeHidden();
            await page.locator('#profileName').fill('Nova <script>');
            await page.getByRole('button', { name: 'Avatar quest', exact: true }).click();
            await page.locator('#profileSaveButton').click();
            await expect(page.locator('#profileMessage')).toHaveText('Tu perfil está actualizado.');
            await expect(page.locator('#authTitle')).toHaveText('Nova <script>');
            assert.equal(await page.locator('#authTitle script').count(), 0);
            assert.match(await page.evaluate(() => window.currentAccount.photoURL), /\/assets\/avatars\/quest.svg$/);
            await expect(page.locator('#profileAvatar')).toHaveJSProperty('naturalWidth', 96);
            await page.locator('#accountPasswordButton').click();
            await expect(page.locator('#profileMessage')).toContainText('Te enviamos un enlace');
            assert.equal(await page.evaluate(() => window.profileTest.resetEmail), 'jugador@example.com');
            fs.mkdirSync(path.join(root, 'test-results'), { recursive: true });
            await page.screenshot({ path: path.join(root, 'test-results/profile-desktop.png') });
            await page.setViewportSize({ width: 390, height: 844 });
            await page.screenshot({ path: path.join(root, 'test-results/profile-mobile.png') });
            assert.equal(await page.evaluate(() => document.querySelector('.auth-card').scrollWidth > document.querySelector('.auth-card').clientWidth), false);
            await page.setViewportSize({ width: 1440, height: 1000 });
            await page.keyboard.press('Escape');
            await page.evaluate(() => { window.currentAccount = null; accountSDK = null; renderAccount(); });
        });
        await test('Wishlist filtra plataformas y metas sin mezclar monedas ni exponer configuración', async () => {
            await page.evaluate(() => {
                userWishlist = normalizeWishlist({
                    '1': { gameID: '1', title: 'Aventura PC', salePrice: '10', targetPriceUsd: '12' },
                    '2': { gameID: '2', title: 'Juego sin meta', salePrice: '15' },
                    '3': { gameID: '3', title: 'Aventura Xbox', native: true, platform: 'xbox', region: 'MX', currency: 'MXN', store: 'Xbox Store', id: 'ABC', price: 500, salePrice: '500', targetPrice: 300 }
                });
                persistWishlistState({ sync: false }); openWishlistDrawer();
            });
            await expect(page.locator('#wishGoalsCount')).toHaveText('2');
            await expect(page.locator('#wishReachedCount')).toHaveText('1');
            await expect(page.locator('#wishlistItemsContainer > *')).toHaveCount(3);
            await expect(page.locator('#wishlistDrawerModal')).not.toContainText('Firebase');
            await page.locator('#wishPlatform').selectOption('xbox');
            await expect(page.locator('#wishlistItemsContainer')).toContainText('Aventura Xbox');
            await expect(page.locator('#wishlistItemsContainer > *')).toHaveCount(1);
            await page.locator('#wishPlatform').selectOption('all');
            await page.locator('#wishOrder').selectOption('reached');
            await expect(page.locator('#wishlistItemsContainer')).toContainText('Aventura PC');
            await expect(page.locator('#wishlistItemsContainer')).not.toContainText('Aventura Xbox');
            await page.locator('#wishSearch').fill('No existe');
            await expect(page.locator('#wishlistItemsContainer')).toContainText('No hay favoritos con estos filtros');
            await page.locator('#wishSearch').fill('');
            await page.locator('#wishOrder').selectOption('recent');
            await page.setViewportSize({ width: 390, height: 844 });
            await page.screenshot({ path: path.join(root, 'test-results/wishlist-mobile.png') });
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            await page.setViewportSize({ width: 1440, height: 1000 });
            await page.keyboard.press('Escape');
        });
        await test('Favoritos revisa cambios comparables en las cuatro plataformas y conserva lo comprado', async () => {
            mode = {wishlistReview:true};
            await page.evaluate(() => {
                const items = {
                    900:{title:'Revisión PC', salePrice:10, targetPriceUsd:8, storeID:'1', dealID:'same'}
                };
                for (const [platform, title, store, price] of [
                    ['xbox','Revisión Xbox','Xbox Store',300],
                    ['ps','Revisión PlayStation','PlayStation Store',500],
                    ['switch','Revisión Switch','Nintendo eShop',100]
                ]) {
                    items[platform] = {id:platform, title, native:true, platform, store, region:'MX', currency:'MXN', price, salePrice:price};
                }
                userWishlist = normalizeWishlist(items);
                persistWishlistState({sync:false});
                openWishlistDrawer();
            });
            await expect(page.locator('#wishChangeCount')).toHaveText('4');
            await page.getByText('Qué cambió en tus favoritos').click();
            await expect(page.locator('#wishLowerCount')).toHaveText('3');
            await expect(page.locator('#wishHigherCount')).toHaveText('1');
            await expect(page.locator('#wishReachedCount')).toHaveText('1');
            const pc = page.locator('[data-wish-key="900"]');
            await expect(pc).toContainText('Bajó $3.00 USD');
            await expect(page.locator('[data-wish-key="switch"]')).toContainText('Bajó $100.00 MXN');
            await expect(page.locator('[data-wish-key="ps"]')).toContainText('Subió $50.00 MXN');
            await page.locator('#wishOrder').selectOption('changed');
            await expect(page.locator('#wishlistItemsContainer > *')).toHaveCount(4);
            await page.locator('#wishOrder').selectOption('recent');
            await pc.locator('.wish-owned-button').click();
            await expect(pc.locator('.wish-owned-button')).toHaveAttribute('aria-pressed','true');
            await expect(page.locator('#wishReachedCount')).toHaveText('0');
            await page.locator('#wishHideOwned').check();
            await expect(pc).toHaveCount(0);
            await page.reload();
            await page.locator('#wishlistButton').click();
            await page.locator('#wishHideOwned').uncheck();
            await expect(pc.locator('.wish-owned-button')).toHaveAttribute('aria-pressed','true');
            await pc.locator('.wish-owned-button').click();
            await expect(pc.locator('.wish-owned-button')).toHaveAttribute('aria-pressed','false');
            await expect(page.locator('#wishReachedCount')).toHaveText('1');
        });
        await test('Lista de compra conserva la selección y calcula cada subtotal en una moneda', async () => {
            await page.setViewportSize({width:390,height:844});
            await page.evaluate(() => {
                Object.assign(userWishlist.switch, {region:'US', currency:'USD', price:25, salePrice:'25'});
                exchangeRates.MXN = 20;
                persistWishlistState({sync:false});
                renderWishlistDrawerItems();
            });
            for (const gameID of ['900', 'xbox', 'ps', 'switch']) {
                await page.locator(`[data-wish-key="${gameID}"] .wish-plan-button`).click();
            }
            await page.locator('#wishPurchaseView').click();
            await page.getByLabel('Moneda del total').selectOption('MXN');
            await expect(page.locator('#wishPurchaseItems li')).toHaveCount(4);
            await expect(page.locator('#wishPurchaseTotal')).toHaveText('$970.00 MXN');
            await expect(page.locator('#wishPurchaseStatus')).toContainText('Subtotal de 3 de 4 juegos estimado');
            await expect(page.locator('#wishPurchaseItems')).toContainText('Fuera del total');
            await page.getByText('Comparar dos juegos', {exact:true}).click();
            await page.getByLabel('Primer juego').selectOption('xbox');
            await page.getByLabel('Segundo juego').selectOption('ps');
            await expect(page.locator('#wishCompareResult')).toContainText('Diferencia de precio: $270.00 MXN');
            await page.getByLabel('Segundo juego').selectOption('xbox');
            await expect(page.locator('#wishCompareResult')).toContainText('Elige dos juegos distintos');
            await page.getByLabel('Segundo juego').selectOption('switch');
            await expect(page.locator('#wishCompareResult')).toContainText('monedas diferentes');
            await page.getByLabel('Moneda del total').selectOption('USD');
            await expect(page.locator('#wishPurchaseTotal')).toHaveText('$32.00 USD');
            assert.equal(await page.evaluate(() => document.querySelector('#wishPurchasePanel').scrollWidth > document.querySelector('#wishPurchasePanel').clientWidth), false);
            await page.setViewportSize({width:1440,height:1000});
            await page.reload();
            await page.locator('#wishlistButton').click();
            await page.locator('#wishPurchaseView').click();
            await expect(page.locator('#wishPurchaseItems li')).toHaveCount(4);
            await page.getByText('Compartir lista de compra', {exact:true}).click();
            await page.locator('#wishShareButton').click();
            const shareLink = await page.locator('#wishShareLink').inputValue();
            const payload = JSON.parse(Buffer.from(new URL(shareLink).hash.slice(7), 'base64url').toString('utf8'));
            assert.equal(payload.length, 4);
            assert(payload.every(item => Object.keys(item).sort().join(',') === 'edition,platform,title'));
            const recipient = await browser.newPage({viewport:{width:390,height:844}});
            try {
                await recipient.goto(shareLink);
                await expect(recipient.locator('#sharedItems li')).toHaveCount(4);
                await expect(recipient.locator('#sharedItems')).toContainText('Revisión Xbox');
                const searchLink = await recipient.locator('#sharedItems li').filter({hasText:'Revisión Xbox'}).getByRole('link').getAttribute('href');
                assert.equal(new URL(searchLink, url).searchParams.get('plataforma'), 'xbox');
                await recipient.route('**/api/**', route => {
                    const request = new URL(route.request().url());
                    return route.fulfill({json:request.pathname === '/api/console-catalog' ?
                        {platform:'xbox',region:'MX',items:[],sources:[],scope:'Prueba'} : []});
                });
                const searchRequest = recipient.waitForRequest(request => new URL(request.url()).searchParams.get('q') === 'Revisión Xbox');
                await recipient.locator('#sharedItems li').filter({hasText:'Revisión Xbox'}).getByRole('link').click();
                await searchRequest;
                await expect(recipient.locator('#predictiveSearchInput')).toHaveValue('Revisión Xbox');
                await recipient.goto(url + '/lista-compartida#lista=incompleta');
                await expect(recipient.locator('#sharedItems li')).toHaveCount(0);
                await expect(recipient.locator('#sharedStatus')).toContainText('vacío o incompleto');
            } finally { await recipient.close(); }
            await page.getByRole('button', {name:'Quitar Revisión Xbox de la lista de compra'}).click();
            await expect(page.locator('#wishPurchaseItems li')).toHaveCount(3);
        });
        await test('Seleccionar tienda consulta y pagina ese catálogo y conserva el filtro al buscar', async () => {
            await reset();
            const before = calls.length;
            await openCatalogFilters(page);await page.locator('#pcStoreSelect').selectOption('7');
            await expect(cards).toHaveCount(60);
            await page.locator('#loadMoreBtn').click();
            await expect(cards).toHaveCount(61);
            const queries = calls.slice(before).filter(c => new URL(c.url).pathname === '/api/deals');
            assert(queries.length >= 2);
            assert(queries.every(c => new URL(c.url).searchParams.get('storeID') === '7'));
            await page.locator('#predictiveSearchInput').fill('Portal');
            await page.locator('#predictiveSearchInput').press('Enter');
            await expect(cards).toHaveCount(1);
            assert(calls.some(c => { const u = new URL(c.url); return u.pathname === '/api/deals' && u.searchParams.get('title') === 'Portal' && u.searchParams.get('storeID') === '7'; }));
            await expect(page.locator('#pcExternalLinks')).toHaveCount(0);
            await reset();
        });
        await test('Juegos gratis y cambio de plataforma funcionan sin romper la navegación', async () => {
            await page.locator('[data-chip="free"]').click();
            await expect(page.locator('#gamesGrid .free-card')).toHaveCount(1);
            await expect(page.locator('[data-ecosystem]')).toHaveCount(4);
            await page.locator('[data-chip="top"]').click();
            await expect(cards).toHaveCount(60);
            await expect(cards.first().locator('.pc-card-actions a')).toHaveAttribute('href', /cheapshark.*redirect/);
        });
        await test('Filtros personalizados y caché de consultas', async () => {
            await reset();
            const before = calls.filter(c => c.url.includes('/deals?')).length;
            await page.evaluate(() => executeCatalogFetch(true));
            assert.equal(calls.filter(c => c.url.includes('/deals?')).length, before);
            await openCatalogFilters(page);
            await page.locator('#drawerDiscountMode').selectOption('exact');
            await page.locator('#drawerDiscountSlider').fill('90');
            await page.evaluate(() => applyCustomDrawerFilters());
            await expect(cards).toHaveCount(0);
            await expect(page.locator('#emptyState')).toBeVisible();
        });
        await test('Diseño móvil y escritorio sin desbordamiento horizontal', async () => {
            await reset();
            await page.setViewportSize({ width: 390, height: 844 });
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            await page.screenshot({ path: path.join(root, 'test-results', 'mobile.png'), fullPage: false });
            await page.setViewportSize({ width: 1440, height: 1000 });
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            await page.screenshot({ path: path.join(root, 'test-results', 'desktop.png'), fullPage: false });
        });
        assert.deepEqual(errors, [], 'Errores JavaScript del navegador');
        console.log(`\n${passed} pruebas aprobadas; ningún error JavaScript no controlado.`);
    } finally {
        await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
