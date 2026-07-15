/* ============================================================
   AI CHATBOT - App Logic
   ============================================================ */

const messagesContainer = document.getElementById('messages-container');
const typingIndicator = document.getElementById('typing-indicator');
const messageInput = document.getElementById('message-input');
const btnSend = document.getElementById('btn-send');
const btnNewChat = document.getElementById('btn-new-chat');
const btnClearChat = document.getElementById('btn-clear-chat');
const btnAttach = document.getElementById('btn-attach');
const btnMic = document.getElementById('btn-mic');
const btnStopSpeak = document.getElementById('btn-stop-speak');
const sidebar = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebar-toggle');
const sidebarOverlay = document.getElementById('sidebar-overlay');
const searchChats = document.getElementById('search-chats');
const chatHistory = document.getElementById('chat-history');
const voiceStatus = document.getElementById('voice-status-text');
const headerStatus = document.getElementById('header-status');
const canvas = document.getElementById('aurora-canvas');
const ctx = canvas.getContext('2d');

let messages = [];
let isTyping = false;
let recognition = null;
let speakingUtterance = null;
let particles = [];

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatMessage(text) {
  return escapeHtml(text)
    .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

function currentTime() {
  return new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit' }).format(new Date());
}

function aiAvatarSvg() {
  return `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2L2 7l10 5 10-5-10-5z" fill="white" opacity=".95"/>
      <path d="M2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/>
    </svg>`;
}

function createMessageEl(role, text) {
  const row = document.createElement('div');
  row.className = `message-row ${role}`;

  const avatar = document.createElement('div');
  avatar.className = `msg-avatar ${role === 'ai' ? 'ai-av' : 'user-av'}`;
  avatar.innerHTML = role === 'ai' ? aiAvatarSvg() : '<span aria-hidden="true">H</span>';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.innerHTML = `${formatMessage(text)}<span class="msg-time">${currentTime()}</span>`;

  row.append(avatar, bubble);
  return row;
}

function renderWelcome() {
  messagesContainer.innerHTML = `
    <section class="welcome-card" aria-label="Welcome">
      <div class="welcome-icon">${aiAvatarSvg()}</div>
      <h2 class="welcome-title">How can I help today?</h2>
      <p class="welcome-subtitle">Ask a question, draft something, brainstorm ideas, or paste code you want help with.</p>
      <div class="welcome-chips">
        <button class="chip" type="button">Explain this app</button>
        <button class="chip" type="button">Give me project ideas</button>
        <button class="chip" type="button">Help debug code</button>
      </div>
    </section>`;

  messagesContainer.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      messageInput.value = chip.textContent;
      autoResizeInput();
      messageInput.focus();
    });
  });
}

function renderMessages() {
  messagesContainer.innerHTML = '';
  if (messages.length === 0) {
    renderWelcome();
    return;
  }

  for (const message of messages) {
    messagesContainer.appendChild(createMessageEl(message.role, message.text));
  }
  scrollToBottom();
}

function scrollToBottom() {
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function autoResizeInput() {
  messageInput.style.height = 'auto';
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 140)}px`;
}

function showTyping() {
  isTyping = true;
  typingIndicator.classList.remove('hidden');
  headerStatus.textContent = 'Thinking...';
}

function hideTyping() {
  isTyping = false;
  typingIndicator.classList.add('hidden');
  headerStatus.textContent = 'Online - Ready to assist';
}

function setSendEnabled(enabled) {
  btnSend.disabled = !enabled;
  btnSend.style.opacity = enabled ? '1' : '0.5';
  btnSend.style.pointerEvents = enabled ? '' : 'none';
}

async function sendMessage() {
  const text = messageInput.value.trim();
  if (!text || isTyping) return;

  messages.push({ role: 'user', text });
  renderMessages();
  messageInput.value = '';
  autoResizeInput();
  showTyping();
  setSendEnabled(false);

  try {
    const apiMessages = messages.map((message) => ({
      role: message.role === 'ai' ? 'assistant' : 'user',
      content: message.text,
    }));

    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: apiMessages }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }

    const reply = data.reply || 'No response received.';
    messages.push({ role: 'ai', text: reply });
    messagesContainer.appendChild(createMessageEl('ai', reply));
    speak(reply);
  } catch (err) {
    console.error('Chat error:', err);
    const errorText = `Something went wrong: ${err.message}`;
    messages.push({ role: 'ai', text: errorText });
    messagesContainer.appendChild(createMessageEl('ai', errorText));
  } finally {
    hideTyping();
    setSendEnabled(true);
    scrollToBottom();
    messageInput.focus();
  }
}

function startNewChat() {
  messages = [];
  stopSpeaking();
  renderWelcome();
  messageInput.focus();
}

function toggleSidebar(open) {
  sidebar.classList.toggle('open', open);
  sidebarOverlay.classList.toggle('visible', open);
}

function setupVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    voiceStatus.textContent = 'Voice unavailable';
    btnMic.title = 'Voice input is not supported in this browser';
    return;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onstart = () => {
    voiceStatus.textContent = 'Listening...';
  };
  recognition.onresult = (event) => {
    const transcript = Array.from(event.results)
      .map((result) => result[0].transcript)
      .join('');
    messageInput.value = transcript;
    autoResizeInput();
  };
  recognition.onend = () => {
    voiceStatus.textContent = 'Ready';
  };
  recognition.onerror = () => {
    voiceStatus.textContent = 'Voice error';
  };
}

function speak(text) {
  if (!('speechSynthesis' in window)) return;
  stopSpeaking();
  speakingUtterance = new SpeechSynthesisUtterance(text.replace(/[`*_#>]/g, ''));
  speakingUtterance.rate = 1;
  speakingUtterance.onstart = () => {
    btnStopSpeak.style.display = '';
  };
  speakingUtterance.onend = () => {
    btnStopSpeak.style.display = 'none';
  };
  window.speechSynthesis.speak(speakingUtterance);
}

function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  btnStopSpeak.style.display = 'none';
}

function setupAurora() {
  const resize = () => {
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.floor(window.innerWidth * scale);
    canvas.height = Math.floor(window.innerHeight * scale);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    particles = Array.from({ length: 58 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      radius: 1 + Math.random() * 2.5,
      dx: -0.25 + Math.random() * 0.5,
      dy: -0.18 + Math.random() * 0.36,
      alpha: 0.1 + Math.random() * 0.35,
    }));
  };

  const draw = () => {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const gradient = ctx.createRadialGradient(
      window.innerWidth * 0.28,
      window.innerHeight * 0.18,
      20,
      window.innerWidth * 0.5,
      window.innerHeight * 0.45,
      Math.max(window.innerWidth, window.innerHeight)
    );
    gradient.addColorStop(0, 'rgba(108, 99, 255, 0.24)');
    gradient.addColorStop(0.45, 'rgba(0, 210, 255, 0.12)');
    gradient.addColorStop(1, 'rgba(10, 14, 26, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

    for (const particle of particles) {
      particle.x += particle.dx;
      particle.y += particle.dy;
      if (particle.x < 0) particle.x = window.innerWidth;
      if (particle.x > window.innerWidth) particle.x = 0;
      if (particle.y < 0) particle.y = window.innerHeight;
      if (particle.y > window.innerHeight) particle.y = 0;

      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(180, 230, 255, ${particle.alpha})`;
      ctx.fill();
    }

    requestAnimationFrame(draw);
  };

  window.addEventListener('resize', resize);
  resize();
  draw();
}

messageInput.addEventListener('input', autoResizeInput);
messageInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

btnSend.addEventListener('click', sendMessage);
btnNewChat.addEventListener('click', startNewChat);
btnClearChat.addEventListener('click', startNewChat);
btnAttach.addEventListener('click', () => {
  messageInput.value = `${messageInput.value}${messageInput.value ? '\n' : ''}[File attachment is not enabled in this local demo]`;
  autoResizeInput();
  messageInput.focus();
});
btnMic.addEventListener('click', () => recognition?.start());
btnStopSpeak.addEventListener('click', stopSpeaking);
sidebarToggle.addEventListener('click', () => toggleSidebar(true));
sidebarOverlay.addEventListener('click', () => toggleSidebar(false));

searchChats.addEventListener('input', () => {
  const query = searchChats.value.toLowerCase();
  chatHistory.querySelectorAll('.chat-history-item').forEach((item) => {
    item.style.display = item.textContent.toLowerCase().includes(query) ? '' : 'none';
  });
});

chatHistory.addEventListener('click', (event) => {
  const item = event.target.closest('.chat-history-item');
  if (!item) return;
  chatHistory.querySelectorAll('.chat-history-item').forEach((entry) => entry.classList.remove('active'));
  item.classList.add('active');
  toggleSidebar(false);
});

setupVoiceInput();
setupAurora();
renderWelcome();
messageInput.focus();
