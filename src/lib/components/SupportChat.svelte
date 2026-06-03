<script lang="ts">
  let chatOpen = $state(false);
  let chatInput = $state('');
  let chatLoading = $state(false);
  let chatMessages = $state<{ role: 'user' | 'pi'; text: string }[]>([
    { role: 'pi', text: 'Hi, saya siap membantu seputar IT Operations Hub. Ada yang bisa saya bantu?' }
  ]);

  async function sendPiMessage() {
    const message = chatInput.trim();
    if (!message || chatLoading) return;

    chatMessages = [...chatMessages, { role: 'user', text: message }];
    chatInput = '';
    chatLoading = true;

    try {
      const response = await fetch('/pi-chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message })
      });
      const result = (await response.json()) as { response?: string; error?: string };
      chatMessages = [...chatMessages, { role: 'pi', text: result.response ?? result.error ?? 'No response.' }];
    } catch {
      chatMessages = [...chatMessages, { role: 'pi', text: 'Maaf, bantuan chat sedang belum bisa merespons. Silakan coba lagi sebentar lagi.' }];
    } finally {
      chatLoading = false;
    }
  }
</script>

<button class="pi-chat-button" onclick={() => (chatOpen = !chatOpen)} aria-label="Open support chat" title="Chat with support assistant">
  ✦
</button>

{#if chatOpen}
  <aside class="pi-chat-panel" aria-label="Support chat">
    <div class="pi-chat-header">
      <div>
        <strong>Support Assistant</strong>
        <span>Help for this dashboard</span>
      </div>
      <button onclick={() => (chatOpen = false)} aria-label="Close support chat">×</button>
    </div>

    <div class="pi-chat-messages">
      {#each chatMessages as message}
        <div class="pi-message {message.role}">
          {message.text}
        </div>
      {/each}
      {#if chatLoading}
        <div class="pi-message pi">Sebentar ya…</div>
      {/if}
    </div>

    <div class="pi-chat-input">
      <textarea
        bind:value={chatInput}
        rows="2"
        maxlength="2000"
        placeholder="Tanyakan kebutuhan dashboard..."
        onkeydown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            void sendPiMessage();
          }
        }}
      ></textarea>
      <button onclick={() => void sendPiMessage()} disabled={chatLoading || !chatInput.trim()}>
        Send
      </button>
    </div>
  </aside>
{/if}

<style>
  .pi-chat-button {
    position: fixed;
    right: 24px;
    bottom: 24px;
    z-index: 9999;
    width: 46px;
    height: 46px;
    display: grid;
    place-items: center;
    border: 1px solid var(--ops-border);
    border-radius: 999px;
    background: #2563eb;
    color: white;
    cursor: pointer;
    font-size: 18px;
    box-shadow: 0 16px 34px rgba(37, 99, 235, 0.24);
    transition: transform 0.16s ease, box-shadow 0.16s ease;
  }

  .pi-chat-button:hover {
    transform: translateY(-2px);
    box-shadow: 0 20px 40px rgba(37, 99, 235, 0.3);
  }

  .pi-chat-panel {
    position: fixed;
    right: 24px;
    bottom: 82px;
    z-index: 9999;
    width: min(380px, calc(100vw - 32px));
    height: 500px;
    display: grid;
    grid-template-rows: auto 1fr auto;
    border: 1px solid var(--ops-border);
    border-radius: 20px;
    background: var(--ops-surface);
    color: var(--ops-text);
    box-shadow: 0 24px 70px rgba(15, 23, 42, 0.22);
    overflow: hidden;
    animation: panelIn 0.22s ease both;
  }

  .pi-chat-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 14px 12px;
    border-bottom: 1px solid var(--ops-border);
  }

  .pi-chat-header strong,
  .pi-chat-header span {
    display: block;
  }

  .pi-chat-header strong {
    font-size: 14px;
  }

  .pi-chat-header span {
    color: var(--ops-secondary);
    font-size: 11px;
    margin-top: 2px;
  }

  .pi-chat-header button {
    width: 28px;
    height: 28px;
    border: 1px solid var(--ops-border);
    border-radius: 999px;
    background: var(--ops-surface-muted);
    color: var(--ops-secondary);
    cursor: pointer;
    font-size: 18px;
  }

  .pi-chat-messages {
    padding: 14px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .pi-message {
    max-width: 86%;
    padding: 10px 12px;
    border-radius: 14px;
    font-size: 13px;
    line-height: 1.55;
    white-space: pre-wrap;
  }

  .pi-message.pi {
    align-self: flex-start;
    background: var(--ops-surface-muted);
    border: 1px solid var(--ops-border-soft);
    color: var(--ops-text);
  }

  .pi-message.user {
    align-self: flex-end;
    background: #2563eb;
    color: white;
  }

  .pi-chat-input {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 10px;
    padding: 12px;
    border-top: 1px solid var(--ops-border);
  }

  .pi-chat-input textarea {
    width: 100%;
    resize: none;
    border: 1px solid var(--ops-border);
    border-radius: 14px;
    background: var(--ops-surface-muted);
    color: var(--ops-text);
    font: inherit;
    font-size: 13px;
    padding: 10px;
    outline: none;
  }

  .pi-chat-input button {
    align-self: end;
    border: 0;
    border-radius: 12px;
    background: #2563eb;
    color: white;
    padding: 10px 12px;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }

  .pi-chat-input button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  @keyframes panelIn {
    from {
      opacity: 0;
      transform: translateY(8px) scale(0.98);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
</style>
