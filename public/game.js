// ══ TETRIS ENGINE ══
const COLS=10,ROWS=20,CELL=28,MINI=16;
const PIECES={
  I:{shape:[[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],color:'#00f5ff'},
  O:{shape:[[1,1],[1,1]],color:'#ffe600'},
  T:{shape:[[0,1,0],[1,1,1],[0,0,0]],color:'#bf00ff'},
  S:{shape:[[0,1,1],[1,1,0],[0,0,0]],color:'#00e000'},
  Z:{shape:[[1,1,0],[0,1,1],[0,0,0]],color:'#ff3060'},
  J:{shape:[[1,0,0],[1,1,1],[0,0,0]],color:'#4040ff'},
  L:{shape:[[0,0,1],[1,1,1],[0,0,0]],color:'#ff8800'},
};
const PKEYS=Object.keys(PIECES);
const KICKS={
  normal:{
    '0-1':[[-1,0],[-1,1],[0,-2],[-1,-2]],
    '1-0':[[1,0],[1,-1],[0,2],[1,2]],
    '1-2':[[1,0],[1,-1],[0,2],[1,2]],
    '2-1':[[-1,0],[-1,1],[0,-2],[-1,-2]],
    '2-3':[[1,0],[1,1],[0,-2],[1,-2]],
    '3-2':[[-1,0],[-1,-1],[0,2],[-1,2]],
    '3-0':[[-1,0],[-1,-1],[0,2],[-1,2]],
    '0-3':[[1,0],[1,1],[0,-2],[1,-2]],
  },
  I:{
    '0-1':[[-2,0],[1,0],[-2,-1],[1,2]],
    '1-0':[[2,0],[-1,0],[2,1],[-1,-2]],
    '1-2':[[-1,0],[2,0],[-1,2],[2,-1]],
    '2-1':[[1,0],[-2,0],[1,-2],[-2,1]],
    '2-3':[[2,0],[-1,0],[2,1],[-1,-2]],
    '3-2':[[-2,0],[1,0],[-2,-1],[1,2]],
    '3-0':[[1,0],[-2,0],[1,-2],[-2,1]],
    '0-3':[[-1,0],[2,0],[-1,2],[2,-1]],
  }
};
const ATTACK=[0,0,1,2,4];// lines cleared -> garbage sent
const COLORS={0:'#0d0d1f',...Object.fromEntries(PKEYS.map(k=>[k,PIECES[k].color]))};

function rotate(mat,dir=1){
  const n=mat.length;
  return mat[0].map((_,c)=>mat.map((_,r)=>dir>0?mat[n-1-c][r]:mat[c][n-1-r]));
}
function deepClone(b){return b.map(r=>[...r]);}

class TetrisEngine{
  constructor(){this.reset();}
  reset(){
    this.board=Array.from({length:ROWS},()=>Array(COLS).fill(0));
    this.bag=[];this.nextPieces=[];
    this.held=null;this.canHold=true;
    this.score=0;this.lines=0;this.level=1;
    this.dead=false;this.garbageQueue=0;
    this._fillBag();this._fillBag();
    this.current=this._spawn();
  }
  _fillBag(){
    const b=[...PKEYS].sort(()=>Math.random()-0.5);
    this.bag.push(...b);
    this.nextPieces.push(...b.map(k=>({key:k,shape:[...PIECES[k].shape.map(r=>[...r])],color:PIECES[k].color,rot:0})));
  }
  _spawn(){
    if(this.bag.length<7)this._fillBag();
    const key=this.bag.shift();
    this.nextPieces.shift();
    const p={key,shape:PIECES[key].shape.map(r=>[...r]),color:PIECES[key].color,rot:0,x:3,y:key==='I'?-1:0};
    if(!this._valid(p,0,0))this.dead=true;
    return p;
  }
  _valid(p,dx,dy,sh){
    const s=sh||p.shape;
    for(let r=0;r<s.length;r++)for(let c=0;c<s[r].length;c++){
      if(!s[r][c])continue;
      const nx=p.x+c+dx,ny=p.y+r+dy;
      if(nx<0||nx>=COLS||ny>=ROWS)return false;
      if(ny>=0&&this.board[ny][nx])return false;
    }return true;
  }
  move(dx){if(this._valid(this.current,dx,0))this.current.x+=dx;}
  softDrop(){
    if(this._valid(this.current,0,1)){this.current.y++;this.score+=1;return true;}
    this._lock();return false;
  }
  hardDrop(){
    let drop=0;
    while(this._valid(this.current,0,drop+1))drop++;
    this.current.y+=drop;this.score+=drop*2;this._lock();
  }
  rotate(dir=1){
    const p=this.current;
    const ns=rotate(p.shape,dir);
    const nr=(p.rot+dir+4)%4;
    const key=`${p.rot}-${nr}`;
    const table=p.key==='I'?KICKS.I:KICKS.normal;
    const kicks=[[0,0],...(table[key]||[])];
    for(const[dx,dy]of kicks){
      if(this._valid({...p,shape:ns},dx,-dy)){
        p.shape=ns;p.rot=nr;p.x+=dx;p.y-=dy;return;
      }
    }
  }
  hold(){
    if(!this.canHold)return;
    const k=this.current.key;
    if(this.held){
      const hk=this.held;
      this.current={key:hk,shape:PIECES[hk].shape.map(r=>[...r]),color:PIECES[hk].color,rot:0,x:3,y:hk==='I'?-1:0};
    }else{this.current=this._spawn();}
    this.held=k;this.canHold=false;
  }
  _lock(){
    const p=this.current;
    p.shape.forEach((row,r)=>row.forEach((v,c)=>{
      if(v&&p.y+r>=0)this.board[p.y+r][p.x+c]=p.key;
    }));
    this.canHold=true;
    const cleared=this._clearLines();
    if(cleared>0){
      const atk=ATTACK[Math.min(cleared,4)];
      if(atk>0)this._onAttack&&this._onAttack(atk);
    }
    if(this.garbageQueue>0){this._addGarbage(this.garbageQueue);this.garbageQueue=0;}
    this.current=this._spawn();
  }
  _clearLines(){
    let count=0;
    for(let r=ROWS-1;r>=0;r--){
      if(this.board[r].every(c=>c!==0)){
        this.board.splice(r,1);
        this.board.unshift(Array(COLS).fill(0));
        count++;r++;
      }
    }
    const pts=[0,100,300,500,800];
    this.score+=pts[Math.min(count,4)]*this.level;
    this.lines+=count;
    this.level=Math.floor(this.lines/10)+1;
    return count;
  }
  _addGarbage(n){
    const gap=Math.floor(Math.random()*COLS);
    for(let i=0;i<n;i++){
      this.board.shift();
      const row=Array(COLS).fill('G');
      row[gap]=0;
      this.board.push(row);
    }
  }
  addGarbage(n){this.garbageQueue+=n;}
  ghostY(){
    let dy=0;
    while(this._valid(this.current,0,dy+1))dy++;
    return this.current.y+dy;
  }
  getState(){
    return{board:deepClone(this.board),score:this.score,lines:this.lines,level:this.level,
      current:{...this.current,shape:deepClone(this.current.shape)},
      next:this.nextPieces.slice(0,3).map(p=>({key:p.key,color:p.color})),
      held:this.held,dead:this.dead,ghost:this.ghostY()};
  }
}

// ══ DRAWING ══
function drawBoard(ctx,state,cs){
  const{board,current,ghost}=state;
  ctx.fillStyle='#0d0d1f';ctx.fillRect(0,0,COLS*cs,ROWS*cs);
  // grid
  ctx.strokeStyle='rgba(255,255,255,0.04)';ctx.lineWidth=0.5;
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){ctx.strokeRect(c*cs,r*cs,cs,cs);}
  // board cells
  board.forEach((row,r)=>row.forEach((v,c)=>{
    if(v){drawCell(ctx,c,r,v==='G'?'#444466':PIECES[v]?.color||'#888',cs);}
  }));
  // ghost
  if(current&&ghost!==undefined){
    const p=current;
    p.shape.forEach((row,r)=>row.forEach((v,c)=>{
      if(v){const gx=p.x+c,gy=ghost+r;if(gy>=0&&gy<ROWS){
        ctx.fillStyle='rgba(255,255,255,0.1)';
        ctx.fillRect(gx*cs+1,gy*cs+1,cs-2,cs-2);
        ctx.strokeStyle='rgba(255,255,255,0.25)';ctx.lineWidth=1;
        ctx.strokeRect(gx*cs+1,gy*cs+1,cs-2,cs-2);
      }}
    }));
  }
  // current piece
  if(current){
    current.shape.forEach((row,r)=>row.forEach((v,c)=>{
      if(v){const px=current.x+c,py=current.y+r;if(py>=0)drawCell(ctx,px,py,current.color,cs);}
    }));
  }
}

function drawCell(ctx,c,r,color,cs){
  const x=c*cs,y=r*cs;
  ctx.fillStyle=color;ctx.fillRect(x+1,y+1,cs-2,cs-2);
  ctx.fillStyle='rgba(255,255,255,0.25)';ctx.fillRect(x+1,y+1,cs-2,4);
  ctx.fillStyle='rgba(0,0,0,0.2)';ctx.fillRect(x+1,y+cs-4,cs-2,3);
}

function drawMini(ctx,board,cs){
  ctx.fillStyle='#0d0d1f';ctx.fillRect(0,0,COLS*cs,ROWS*cs);
  ctx.strokeStyle='rgba(255,255,255,0.03)';ctx.lineWidth=0.5;
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)ctx.strokeRect(c*cs,r*cs,cs,cs);
  board.forEach((row,r)=>row.forEach((v,c)=>{
    if(v){drawCell(ctx,c,r,v==='G'?'#444466':PIECES[v]?.color||'#888',cs);}
  }));
}

function drawPiecePreview(ctx,key,cs){
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  if(!key)return;
  const shape=PIECES[key].shape;const color=PIECES[key].color;
  const cols=shape[0].length,rows=shape.length;
  const ox=Math.floor((4-cols)/2),oy=Math.floor((4-rows)/2);
  shape.forEach((row,r)=>row.forEach((v,c)=>{
    if(v)drawCell(ctx,ox+c,oy+r,color,cs);
  }));
}

// ══ UI HELPERS ══
const $ = id=>document.getElementById(id);
const views=['login','roomlist','lobby','game','gameover','leaderboard'];
function showView(v){
  views.forEach(n=>$(`view-${n}`).classList.remove('active'));
  $(`view-${v}`).classList.add('active');
}

function toast(msg,type='info',dur=3000){
  const d=document.createElement('div');
  d.className=`toast ${type}`;d.textContent=msg;
  $('toast-container').appendChild(d);
  setTimeout(()=>d.remove(),dur);
}

// Seat dropdown
window.addEventListener('DOMContentLoaded', () => {
  const s = $('sel-seat');
  if (s) {
    s.innerHTML = '<option value="">選擇</option>';
    for (let i = 1; i <= 30; i++) {
      const o = document.createElement('option');
      o.value = i; o.textContent = i;
      s.appendChild(o);
    }
  }
});

// ══ SOCKET ══
const socket=io();
let myIndex=-1,myName='',roomPlayers=[],isAdmin=false;
let gameEngines={};// index->TetrisEngine (only local player has engine)
let boardStates={};// index->{board,...} remote
let localIdx=-1;
let gameLoopId=null;
let lastTime=0;
let dropAcc=0;
let prevFrom='';

// ── Login ──
$('btn-login').onclick=()=>{
  const grade=$('sel-grade').value,cls=$('sel-cls').value,seat=$('sel-seat').value;
  if(!grade||!cls||!seat){toast('請選擇年級、班級、座號','warn');return;}
  socket.emit('login',{grade,cls,seat});
};
socket.on('loginOk',({key,name})=>{
  myName=name;
  showView('roomlist');
  socket.emit('getRooms');
});

// ── Room List ──
socket.on('roomList', (list) => {
  const tbody = $('room-list-body');
  const empty = $('room-list-empty');
  tbody.innerHTML = '';
  
  if (!list || list.length === 0) {
    empty.style.display = 'block';
  } else {
    empty.style.display = 'none';
    list.forEach(r => {
      const tr = document.createElement('tr');
      const isFull = r.count >= 3;
      tr.innerHTML = `
        <td style="padding:12px 8px; font-family:'Orbitron', sans-serif; color:var(--cyan);">${r.id}</td>
        <td style="padding:12px 8px; text-align:center;">${r.count}/3</td>
        <td style="padding:12px 8px; text-align:center; color:${isFull ? 'var(--red)' : 'var(--green)'};">${isFull ? '滿員' : '等待中'}</td>
        <td style="padding:12px 8px; text-align:right;">
          <button class="btn btn-secondary" style="width:auto; padding:6px 12px; margin:0;" onclick="joinRoom('${r.id}')" ${isFull ? 'disabled' : ''}>加入</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }
});

window.joinRoom = function(id) {
  socket.emit('joinRoom', id);
};

$('btn-create-room').onclick = () => socket.emit('createRoom');
$('btn-roomlist-refresh').onclick = () => socket.emit('getRooms');
$('btn-roomlist-back').onclick = () => location.reload();

socket.on('joinError', (msg) => {
  toast(msg, 'err');
  socket.emit('getRooms');
});

// ── Lobby ──
socket.on('joinedRoom',({roomId,myIndex:mi,isAdmin:ia,players,admin})=>{
  myIndex=mi;isAdmin=ia||socket.id===admin;localIdx=mi;
  roomPlayers=players;
  showView('lobby');
  $('room-id-display').textContent=roomId;
  updateLobbySlots(players,admin);
  updateStartBtn(players.length);
});
socket.on('roomUpdate',({roomId,players,admin,status})=>{
  if(status==='playing')return;
  roomPlayers=players;
  isAdmin = socket.id === admin;
  $('room-id-display').textContent=roomId;
  updateLobbySlots(players,admin);
  updateStartBtn(players.length);
  toast(`玩家更新 (${players.length}人)`,'info',1500);
});

function updateLobbySlots(players,admin){
  for(let i=0;i<3;i++){
    const slot=$(`slot-${i}`);const p=players[i];
    if(p){
      const isAd = p.index === players.findIndex(x => x.key === (roomPlayers.find(r => r.socketId === admin || r.index === 0)?.key));
      slot.className='player-slot filled'+(admin && p.index === 0 ? ' admin-slot':'');
      slot.innerHTML=`<span class="slot-num">${i+1}</span><span class="slot-name">${p.name}</span>${i===0?'<span class="slot-badge">房主</span>':''}`;
    }else{
      slot.className='player-slot';
      slot.innerHTML=`<span class="slot-num">${i+1}</span><span class="slot-name slot-empty">等待玩家...</span>`;
    }
  }
}
function updateStartBtn(n){
  $('btn-start').disabled=!(isAdmin&&n>=2);
  $('lobby-status').textContent=n>=2?`已有 ${n} 人，房主可開始！`:`等待玩家加入... (${n}/2~3人)`;
  $('lobby-status').className='lobby-status'+(n<2?' pulse':'');
}

$('btn-start').onclick=()=>socket.emit('startGame');
$('btn-leave').onclick=()=>{
  socket.emit('leaveRoom');
  showView('roomlist');
  socket.emit('getRooms');
};

// ── Game Start ──
socket.on('gameStart',({players})=>{
  roomPlayers=players;
  localIdx=myIndex;
  buildGameArena(players);
  showView('game');
  $('game-player-label').textContent=`你是：${myName}`;
  startLocalGame();
});

// ── Arena builder ──
function buildGameArena(players){
  const arena=$('game-arena');arena.innerHTML='';
  players.forEach(p=>{
    const isMe=p.index===localIdx;
    const cs=isMe?CELL:MINI;
    const panel=document.createElement('div');
    panel.className='player-panel';panel.id=`panel-${p.index}`;

    const label=document.createElement('div');
    label.className='player-label'+(isMe?' me':'');
    label.id=`label-${p.index}`;label.textContent=p.name;
    panel.appendChild(label);

    if(isMe){
      // Full panel with side info
      const row=document.createElement('div');row.style.cssText='display:flex;gap:10px;align-items:flex-start;';
      
      // Left info
      const leftInfo=document.createElement('div');leftInfo.className='side-info';
      leftInfo.innerHTML=`
        <div class="info-box"><label>HOLD</label><canvas id="cvs-hold" width="${4*18}" height="${4*18}"></canvas></div>
        <div class="info-box"><label>垃圾行</label><div class="val" id="garbage-count">0</div></div>
        <div id="garbage-alert" class="garbage-alert" style="visibility:hidden">⚠ 垃圾行!</div>`;
      
      // Board
      const bwrap=document.createElement('div');bwrap.className='board-wrap me';bwrap.id=`bwrap-${p.index}`;
      const cvs=document.createElement('canvas');cvs.id=`cvs-${p.index}`;cvs.width=COLS*cs;cvs.height=ROWS*cs;
      bwrap.appendChild(cvs);
      
      // Right info
      const rightInfo=document.createElement('div');rightInfo.className='side-info';
      rightInfo.innerHTML=`
        <div class="info-box"><label>NEXT</label>
          ${[0,1,2].map(i=>`<canvas id="cvs-next-${i}" width="${4*16}" height="${4*16}"></canvas>`).join('')}
        </div>
        <div class="info-box"><label>SCORE</label><div class="val yellow" id="score-val">0</div></div>
        <div class="info-box"><label>LINES</label><div class="val" id="lines-val">0</div></div>
        <div class="info-box"><label>LEVEL</label><div class="val green" id="level-val">1</div></div>`;
      
      row.append(leftInfo,bwrap,rightInfo);
      panel.appendChild(row);
    }else{
      // Mini board
      const bwrap=document.createElement('div');bwrap.className='board-wrap';bwrap.id=`bwrap-${p.index}`;
      const cvs=document.createElement('canvas');cvs.id=`cvs-${p.index}`;cvs.width=COLS*cs;cvs.height=ROWS*cs;
      bwrap.appendChild(cvs);
      panel.appendChild(bwrap);
      const si=document.createElement('div');si.className='side-info';si.style.cssText='flex-direction:row;flex-wrap:wrap;justify-content:center;gap:6px;';
      si.innerHTML=`<div class="info-box" style="min-width:60px;padding:8px;"><label>SCORE</label><div class="val yellow" style="font-size:0.95rem;" id="rscore-${p.index}">0</div></div>
        <div class="info-box" style="min-width:60px;padding:8px;"><label>LINES</label><div class="val" style="font-size:0.95rem;" id="rlines-${p.index}">0</div></div>`;
      panel.appendChild(si);
    }
    arena.appendChild(panel);
  });
}

// ── Local Game Loop ──
let eng=null;
function startLocalGame(){
  eng=new TetrisEngine();
  eng._onAttack=(lines)=>{
    socket.emit('sendGarbage',{lines});
    toast(`💥 送出 ${lines} 行垃圾！`,'ok',1500);
  };
  lastTime=0;dropAcc=0;
  if(gameLoopId)cancelAnimationFrame(gameLoopId);
  gameLoopId=requestAnimationFrame(gameLoop);
}

function dropInterval(){return Math.max(100,1000-((eng.level-1)*80));}

function gameLoop(ts){
  if(!eng||eng.dead){handleLocalDead();return;}
  const dt=ts-lastTime;lastTime=ts;
  dropAcc+=dt;
  if(dropAcc>=dropInterval()){dropAcc=0;eng.softDrop();}
  renderLocal();
  gameLoopId=requestAnimationFrame(gameLoop);
}

function renderLocal(){
  const state=eng.getState();
  const cs=CELL;
  const cvs=$(`cvs-${localIdx}`);if(!cvs)return;
  const ctx=cvs.getContext('2d');
  drawBoard(ctx,state,cs);
  // side info
  $('score-val').textContent=state.score.toLocaleString();
  $('lines-val').textContent=state.lines;
  $('level-val').textContent=state.level;
  // next
  state.next.forEach((p,i)=>{const c=$(`cvs-next-${i}`);if(c){const x=c.getContext('2d');drawPiecePreview(x,p.key,16);}});
  // hold
  const hc=$('cvs-hold');if(hc){const hx=hc.getContext('2d');drawPiecePreview(hx,state.held,18);}
  // garbage
  const gc=$('garbage-count');if(gc)gc.textContent=eng.garbageQueue;
  const ga=$('garbage-alert');if(ga)ga.style.visibility=eng.garbageQueue>0?'visible':'hidden';
  // sync to server (every frame is fine for LAN)
  socket.emit('boardUpdate',{playerIndex:localIdx,board:state.board,score:state.score,lines:state.lines,level:state.level});
}

function handleLocalDead(){
  cancelAnimationFrame(gameLoopId);gameLoopId=null;
  socket.emit('playerDead');
  const bwrap=$(`bwrap-${localIdx}`);
  if(bwrap){bwrap.classList.add('dead');const ov=document.createElement('div');ov.className='dead-overlay';ov.textContent='OUT';bwrap.appendChild(ov);}
  const lbl=$(`label-${localIdx}`);if(lbl)lbl.className='player-label dead';
}

// ── Remote boards ──
socket.on('boardUpdate',({playerIndex,board,score,lines,level})=>{
  if(playerIndex===localIdx)return;
  const cs=MINI;
  const cvs=$(`cvs-${playerIndex}`);if(!cvs)return;
  const ctx=cvs.getContext('2d');
  drawMini(ctx,board,cs);
  const rs=$(`rscore-${playerIndex}`);if(rs)rs.textContent=score?.toLocaleString()||'0';
  const rl=$(`rlines-${playerIndex}`);if(rl)rl.textContent=lines||0;
});

socket.on('receiveGarbage',({lines,fromName})=>{
  if(!eng||eng.dead)return;
  eng.addGarbage(lines);
  toast(`☠ ${fromName} 攻擊你 ${lines} 行！`,'err',2500);
  const bwrap=$(`bwrap-${localIdx}`);
  if(bwrap){bwrap.classList.add('flash');setTimeout(()=>bwrap.classList.remove('flash'),400);}
});

socket.on('playerEliminated',({index,name,disconnected})=>{
  const bwrap=$(`bwrap-${index}`);
  const lbl=$(`label-${index}`);
  if(bwrap&&!bwrap.querySelector('.dead-overlay')){
    bwrap.classList.add('dead');
    const ov=document.createElement('div');ov.className='dead-overlay';ov.textContent=disconnected?'QUIT':'OUT';
    bwrap.appendChild(ov);
  }
  if(lbl)lbl.className='player-label dead';
  toast(`💀 ${name} 被淘汰！`,'warn',2500);
});

socket.on('gameOver',({winner})=>{
  cancelAnimationFrame(gameLoopId);gameLoopId=null;
  setTimeout(()=>showGameOver(winner),1200);
});

function showGameOver(winner){
  if(winner){
    $('go-crown').textContent='🏆';
    $('go-winner-name').textContent=winner.name;
  }else{
    $('go-crown').textContent='🤝';
    $('go-winner-name').textContent='平局';
  }
  const ul=$('go-result-list');ul.innerHTML='';
  roomPlayers.forEach(p=>{
    const li=document.createElement('li');
    const isWin=winner&&p.index===winner.index;
    li.innerHTML=`<span>${p.name}</span><span class="result-badge ${isWin?'win':'lose'}-badge">${isWin?'🏆 勝利':'💀 淘汰'}</span>`;
    ul.appendChild(li);
  });
  showView('gameover');
}

$('btn-play-again').onclick=()=>{location.reload();};

// ── Leaderboard ──
function gotoLB(backView){
  prevFrom=backView;
  socket.emit('getLeaderboard');
}
socket.on('leaderboard',(data)=>{
  const tbody=$('lb-tbody');const empty=$('lb-empty');
  tbody.innerHTML='';
  if(!data.length){empty.style.display='block';tbody.style.display='none';}
  else{
    empty.style.display='none';tbody.style.display='';
    data.forEach((p,i)=>{
      const medals=['🥇','🥈','🥉'];
      const total=p.wins+p.losses;
      const ratio=total?Math.round(p.wins/total*100):0;
      const tr=document.createElement('tr');
      tr.className=i<3?`rank-${i+1}`:'';
      tr.innerHTML=`<td>${i<3?`<span class="rank-medal">${medals[i]}</span>`:i+1}</td>
        <td>${p.name}</td>
        <td class="wins-cell">${p.wins}</td>
        <td class="losses-cell">${p.losses}</td>
        <td class="ratio-cell">${ratio}%</td>`;
      tbody.appendChild(tr);
    });
    }
  showView('leaderboard');
});
$('btn-lb-back').onclick=()=>{showView(prevFrom||'login');};
$('btn-goto-lb').onclick=()=>gotoLB('login');
$('btn-goto-lb2').onclick=()=>gotoLB('lobby');
$('btn-goto-lb3').onclick=()=>gotoLB('game');
$('btn-goto-lb4').onclick=()=>gotoLB('gameover');

// ── Keyboard ──
document.addEventListener('keydown',e=>{
  if(!eng||eng.dead)return;
  switch(e.code){
    case'ArrowLeft': eng.move(-1);break;
    case'ArrowRight':eng.move(1);break;
    case'ArrowDown': eng.softDrop();dropAcc=0;break;
    case'ArrowUp':   eng.rotate(1);break;
    case'KeyZ':      eng.rotate(-1);break;
    case'Space':     e.preventDefault();eng.hardDrop();dropAcc=0;break;
    case'KeyC':case'ShiftLeft':case'ShiftRight': eng.hold();break;
  }
  renderLocal();
});
