require("dotenv").config();
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { Telegraf, Markup } = require("telegraf");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
app.use(express.static("public"));

const PORT = Number(process.env.PORT || 3000);
const rooms = new Map();
const MAX_PLAYERS = 12;

function makeId() {
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}
function roleCounts(n) {
  if (n >= 10) return { monster: 2, traitor: 2, knight: 1 };
  return { monster: 1, traitor: 1, knight: 1 };
}
function makeMap() {
  // 14 room-centres on a 5x4 lattice, connected by a randomized spanning tree
  const cells = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) cells.push({ x, y });
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  const chosen = cells.slice(0, 14).sort((a,b) => a.y-b.y || a.x-b.x);
  const edges = [];
  const connected = [0];
  const remaining = new Set(chosen.slice(1).map((_,i)=>i+1));
  while (remaining.size) {
    const candidates = [];
    for (const a of connected) for (const b of remaining) {
      const d = Math.abs(chosen[a].x-chosen[b].x)+Math.abs(chosen[a].y-chosen[b].y);
      if (d <= 2) candidates.push([a,b]);
    }
    let pair;
    if (candidates.length) pair = candidates[Math.floor(Math.random()*candidates.length)];
    else {
      let best = null, dist = 999;
      for (const a of connected) for (const b of remaining) {
        const d = Math.abs(chosen[a].x-chosen[b].x)+Math.abs(chosen[a].y-chosen[b].y);
        if (d < dist) { dist=d; best=[a,b]; }
      }
      pair = best;
    }
    edges.push(pair);
    connected.push(pair[1]); remaining.delete(pair[1]);
  }
  return { rooms: chosen.map((p,i)=>({
    id:i, x:90+p.x*150, y:90+p.y*125,
    closets: 1+Math.floor(Math.random()*3)
  })), edges };
}
function publicState(room) {
  return {
    code: room.code,
    phase: room.phase,
    timeLeft: room.timeLeft,
    players: [...room.players.values()].map(p => ({
      id:p.id, name:p.name, x:p.x, y:p.y, role:p.role,
      alive:p.alive, hidden:p.hidden, ready:p.ready
    })),
    map: room.map
  };
}
function sendState(room) { io.to(room.code).emit("state", publicState(room)); }
function assignRoles(room) {
  const list = [...room.players.values()].filter(p=>p.alive);
  const c = roleCounts(list.length);
  const shuffled = list.sort(()=>Math.random()-0.5);
  shuffled.forEach((p,i)=>{
    p.role = i<c.monster ? "monster" :
      i<c.monster+c.traitor ? "traitor" :
      i<c.monster+c.traitor+c.knight ? "knight" : "runner";
    p.hidden = false; p.alive = true; p.x = 130+(i%4)*70; p.y = 130+Math.floor(i/4)*70;
  });
}
function startRound(room) {
  if (room.players.size < 5) return;
  room.map = makeMap();
  room.phase = "hide";
  room.timeLeft = 20;
  assignRoles(room);
  sendState(room);
  clearInterval(room.timer);
  room.timer = setInterval(()=>{
    room.timeLeft--;
    if (room.phase==="hide" && room.timeLeft<=0) {
      room.phase="hunt"; room.timeLeft=180;
    } else if (room.phase==="hunt" && room.timeLeft<=0) {
      room.phase="ended";
      clearInterval(room.timer);
      io.to(room.code).emit("message","Vaqt tugadi! Tirik qolganlar g‘alaba qozondi.");
    }
    sendState(room);
  },1000);
}
io.on("connection", socket=>{
  socket.on("createRoom", ({name})=>{
    const code=makeId();
    const room={code,players:new Map(),phase:"lobby",timeLeft:0,map:makeMap(),timer:null};
    rooms.set(code,room); join(socket,room,name);
  });
  socket.on("joinRoom", ({code,name})=>{
    const room=rooms.get(String(code||"").toUpperCase());
    if (!room) return socket.emit("errorMsg","Bunday xona topilmadi.");
    if (room.players.size>=MAX_PLAYERS) return socket.emit("errorMsg","Xona to‘la.");
    if (room.phase!=="lobby") return socket.emit("errorMsg","O‘yin allaqachon boshlangan.");
    join(socket,room,name);
  });
  function join(sock,room,name) {
    sock.join(room.code);
    room.players.set(sock.id,{id:sock.id,name:String(name||"O‘yinchi").slice(0,18),x:130,y:130,role:"waiting",alive:true,hidden:false,ready:false});
    sock.data.room=room.code;
    sock.emit("joined",{code:room.code});
    sendState(room);
  }
  socket.on("startRound",()=>{
    const room=rooms.get(socket.data.room);
    if (!room) return;
    if (room.players.size<5) return socket.emit("errorMsg","Boshlash uchun kamida 5 o‘yinchi kerak.");
    if (room.phase==="lobby" || room.phase==="ended") startRound(room);
  });
  socket.on("move",({x,y})=>{
    const room=rooms.get(socket.data.room), p=room?.players.get(socket.id);
    if (!p || !p.alive || p.hidden || room.phase==="lobby") return;
    p.x=Math.max(35,Math.min(790,Number(x)||p.x));
    p.y=Math.max(35,Math.min(570,Number(y)||p.y));
    sendState(room);
  });
  socket.on("interact",()=>{
    const room=rooms.get(socket.data.room), p=room?.players.get(socket.id);
    if (!p || !p.alive || room.phase!=="hunt") return;
    // Prototype interaction: toggle hiding state. Production version will validate closet proximity.
    p.hidden=!p.hidden;
    sendState(room);
  });
  socket.on("attack",({targetId})=>{
    const room=rooms.get(socket.data.room), p=room?.players.get(socket.id), t=room?.players.get(targetId);
    if (!p || !t || !p.alive || !t.alive || room.phase!=="hunt") return;
    const d=Math.hypot(p.x-t.x,p.y-t.y);
    if (d>65) return;
    if (p.role==="monster" && t.role!=="monster" && t.role!=="traitor") {
      if (t.role==="knight") return; // back-attack direction / hit validation is TODO
      t.alive=false; t.hidden=false;
    } else if (p.role==="knight" && t.role==="monster") {
      if (p.swordUsed) return;
      p.swordUsed=true; t.alive=false;
    }
    sendState(room);
  });
  socket.on("disconnect",()=>{
    const room=rooms.get(socket.data.room);
    if (!room) return;
    room.players.delete(socket.id);
    sendState(room);
    if (!room.players.size) { clearInterval(room.timer); rooms.delete(room.code); }
  });
});

function join(socket,room,name) {}
if (process.env.BOT_TOKEN) {
  const bot=new Telegraf(process.env.BOT_TOKEN);
  bot.start(ctx=>{
    const url=process.env.PUBLIC_URL;
    if (!url || url.includes("example")) return ctx.reply("224 o‘yin serveri hali sozlanmagan. Administrator PUBLIC_URL ni kiritsin.");
    return ctx.reply("224 — qorong‘u xonalardagi quvlashmachoq. O‘yinni oching:",Markup.inlineKeyboard([
      Markup.button.webApp("🎮 224 o‘yinini ochish",url)
    ]));
  });
  bot.launch().then(()=>console.log("Telegram bot ishga tushdi")).catch(console.error);
  process.once("SIGINT",()=>bot.stop("SIGINT"));
  process.once("SIGTERM",()=>bot.stop("SIGTERM"));
}
server.listen(PORT,()=>console.log(`224 server: http://localhost:${PORT}`));
