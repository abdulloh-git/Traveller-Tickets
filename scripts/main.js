// ...existing code...
(() => {
  const $ = (s,root=document)=>root.querySelector(s);
  const q = (s,root=document)=>Array.from(root.querySelectorAll(s));
  const state = {cart: JSON.parse(localStorage.getItem('cart')||'[]')};
  const bookingsKey = 'bookings_demo';

  // accessible live region (for announcements)
  let sr = $('#srStatus');
  if(!sr){
    sr = document.createElement('div');
    sr.id = 'srStatus';
    sr.setAttribute('aria-live','polite');
    sr.style.position = 'absolute';
    sr.style.left = '-9999px';
    sr.style.width = '1px';
    sr.style.height = '1px';
    sr.style.overflow = 'hidden';
    document.body.appendChild(sr);
  }
  const announce = msg => { sr.textContent = msg; setTimeout(()=>{ sr.textContent = '' }, 3000); };

  // currency formatter (adapt to user's locale)
  const fmt = new Intl.NumberFormat(navigator.language || 'en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  // views
  const views = {search:$('#search'), cart:$('#cart'), checkout:$('#checkoutPanel'), history:$('#history')};
  const setView = v=>{
    Object.values(views).forEach(el=>el && el.classList.add('hidden'));
    if(views[v]) views[v].classList.remove('hidden');
    q('.navbtn').forEach(b=>b.setAttribute('aria-pressed','false'));
    const navBtn = $(`#view${capitalize(v)}`);
    if(navBtn) navBtn.setAttribute('aria-pressed','true');
    refresh();
    // ensure focus moves to active panel for screen-reader users
    const panel = views[v];
    if(panel) panel.querySelector('h2')?.focus?.() || panel.setAttribute('tabindex','-1'), panel.focus();
  };
  function capitalize(s){return s.charAt(0).toUpperCase()+s.slice(1);}

  // utilities
  const r = n=>Math.round(n);
  const uid = ()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  const saveCart = ()=>localStorage.setItem('cart',JSON.stringify(state.cart));

  // date input fallback for devices without native date picker
  const dateInput = document.querySelector('input[name="date"]');
  if(dateInput && dateInput.type !== 'date'){
    dateInput.type = 'text';
    dateInput.placeholder = 'YYYY-MM-DD';
    // simple validation helper
    dateInput.addEventListener('blur', e=>{
      const v = e.target.value.trim();
      if(v && !/^\d{4}-\d{2}-\d{2}$/.test(v)){
        announce('Use YYYY-MM-DD date format');
      }
    });
  }

  // search -> generate faux results
  $('#searchForm').addEventListener('submit', e=>{
    e.preventDefault();
    const fd = new FormData(e.target);
    const from = (fd.get('from')||'').trim(), to = (fd.get('to')||'').trim(), date = fd.get('date')||'';
    if(!from||!to){ announce('Enter origin and destination'); return; }
    const mode = fd.get('mode'), pax = Number(fd.get('passengers')||1);
    const seed = (from+to+date+mode).split('').reduce((s,c)=>s+c.charCodeAt(0),0);
    const rng = mulberry32(seed);
    const list = [];
    for(let i=0;i<4;i++){
      const dur = 30 + r(rng()*300);
      const price = r((50 + rng()*400) * (mode==='flight'?2: mode==='train'?1.2:1) * pax);
      list.push({
        id: uid(), mode, from, to, date,
        depart: `${r(6 + rng()*12)}:${String(r(0+rng()*59)).padStart(2,'0')}`,
        duration: `${r(dur/60)}h ${r(dur%60)}m`,
        price
      });
    }
    renderResults(list);
    announce(`${list.length} results found`);
  });

  function renderResults(list){
    const el = $('#results'); el.innerHTML = '';
    list.forEach(item=>{
      const card = document.createElement('div'); card.className='card';
      card.tabIndex = 0;
      card.innerHTML = `<div>
          <div><strong>${item.mode.toUpperCase()}</strong> ${item.from} → ${item.to}</div>
          <div class="meta">${item.date} • dep ${item.depart} • ${item.duration}</div>
        </div>
        <div>
          <div><strong>${fmt.format(item.price)}</strong></div>
          <div><button class="btn add" data-id="${item.id}" aria-label="Add ${item.mode} from ${item.from} to ${item.to} for ${fmt.format(item.price)}">Add</button></div>
        </div>`;
      const addBtn = card.querySelector('.add');

      const addHandler = () => {
        state.cart.push(item); saveCart(); refresh();
        $('#cartCount').textContent = state.cart.length;
        announce(`${item.mode} ticket added to cart`);
      };

      addBtn.addEventListener('click', addHandler);
      // pointer support (works for touch + mouse)
      addBtn.addEventListener('pointerup', e=>{ e.preventDefault(); addHandler(); });
      // keyboard support at card-level (Enter/Space)
      card.addEventListener('keydown', e=>{
        if(e.key === 'Enter' || e.key === ' '){
          e.preventDefault(); addHandler();
        }
      });

      el.appendChild(card);
    });
  }

  // cart UI
  function refresh(){
    const list = $('#cartList'); list.innerHTML = '';
    const total = state.cart.reduce((s,i)=>s+i.price,0);
    $('#total').textContent = fmt.format(total);
    $('#checkout').disabled = state.cart.length===0;
    state.cart.forEach((it,idx)=>{
      const item = document.createElement('div'); item.className='item';
      item.innerHTML = `<div>${it.mode.toUpperCase()} ${it.from}→${it.to} <div class="meta">${it.date} • ${it.depart}</div></div>
                        <div><div><strong>${fmt.format(it.price)}</strong></div>
                        <div><button class="ghost rem" data-i="${idx}" aria-label="Remove ticket ${idx+1}">Remove</button></div></div>`;
      const remBtn = item.querySelector('.rem');
      remBtn.addEventListener('click', e=>{
        state.cart.splice(Number(e.target.dataset.i),1); saveCart(); refresh();
        $('#cartCount').textContent = state.cart.length;
        announce('Item removed from cart');
      });
      remBtn.addEventListener('keydown', e=>{
        if(e.key === 'Enter' || e.key === ' ') { e.preventDefault(); remBtn.click(); }
      });
      list.appendChild(item);
    });

    // history
    const hist = JSON.parse(localStorage.getItem(bookingsKey)||'[]');
    const hlist = $('#historyList'); hlist.innerHTML = '';
    if(hist.length===0) hlist.textContent = 'No bookings yet.';
    hist.slice().reverse().forEach(b=>{
      const d = document.createElement('div'); d.className='item';
      d.innerHTML = `<div><strong>Booking ${b.id}</strong><div class="meta">${b.dateTime}</div></div>
                     <div><div class="meta">${b.items.length} ticket(s)</div><strong>${fmt.format(b.total)}</strong></div>`;
      hlist.appendChild(d);
    });
  }

  // checkout flow
  $('#checkout')?.addEventListener('click', ()=> setView('checkout'));
  $('#cancelCheckout')?.addEventListener('click', ()=> setView('cart'));
  $('#checkoutForm')?.addEventListener('submit', e=>{
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = (fd.get('name')||'').trim(), email = (fd.get('email')||'').trim();
    if(name.length<2 || !email.includes('@')) { announce('Enter valid name and email'); $('#checkoutMsg').textContent='Enter valid name and email'; return; }
    const booking = {id: uid(), dateTime: new Date().toLocaleString(), buyer:{name,email}, items: state.cart.slice(), total: state.cart.reduce((s,i)=>s+i.price,0)};
    const bookings = JSON.parse(localStorage.getItem(bookingsKey)||'[]');
    bookings.push(booking); localStorage.setItem(bookingsKey, JSON.stringify(bookings));
    state.cart = []; saveCart(); $('#cartCount').textContent = 0;
    $('#checkoutMsg').textContent = `Payment accepted — booking ${booking.id}`;
    announce(`Payment accepted. Booking ${booking.id}`);
    setTimeout(()=>{ $('#checkoutMsg').textContent=''; setView('history'); }, 900);
  });

  // nav
  $('#viewSearch')?.addEventListener('click', ()=> setView('search'));
  $('#viewCart')?.addEventListener('click', ()=> setView('cart'));
  $('#viewHistory')?.addEventListener('click', ()=> setView('history'));

  // accessibility: keyboard nav between main buttons (Left/Right)
  q('.navbtn').forEach(btn=>{
    btn.addEventListener('keydown', e=>{
      const idx = q('.navbtn').indexOf?.(btn) ?? q('.navbtn').findIndex(b=>b===btn);
      if(e.key === 'ArrowRight') { q('.navbtn')[(idx+1)%q('.navbtn').length].focus(); }
      if(e.key === 'ArrowLeft') { q('.navbtn')[(idx-1+q('.navbtn').length)%q('.navbtn').length].focus(); }
    });
  });

  // init
  $('#cartCount').textContent = state.cart.length;
  // mark touch-capable devices for potential CSS adjustments
  if('ontouchstart' in window || navigator.maxTouchPoints > 0) document.body.dataset.touch = 'true';
  setView('search');
  refresh();

  // small PRNG for repeatable demo results
  function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; } }
})();