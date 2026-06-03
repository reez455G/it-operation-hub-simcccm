<script lang="ts">
  import type { ActionData } from './$types';

  let { form }: { form: ActionData } = $props();
</script>

<style>
  .login-container {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    min-height: 100vh;
    background: linear-gradient(135deg, hsl(220, 80%, 20%), hsl(260, 60%, 30%));
  }
  .card {
    background: rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(10px);
    padding: 2rem;
    border-radius: 1rem;
    box-shadow: 0 8px 32px rgba(0,0,0,0.2);
    width: 320px;
    color: white;
    animation: slide-up 0.6s ease-out;
  }
  @keyframes slide-up {
    from { opacity: 0; transform: translateY(20px); }
    to { opacity: 1; transform: translateY(0); }
  }
  input {
    width: 100%;
    padding: 0.5rem;
    margin-bottom: 1rem;
    border: none;
    border-radius: 0.4rem;
    background: rgba(255,255,255,0.2);
    color: white;
  }
  button {
    width: 100%;
    padding: 0.6rem;
    border: none;
    border-radius: 0.4rem;
    background: hsl(260, 70%, 55%);
    color: white;
    cursor: pointer;
    transition: background 0.3s;
  }
  button:hover { background: hsl(260, 70%, 45%); }
  .form-error {
    margin-bottom: 1rem;
    color: #fecaca;
    font-size: 0.9rem;
  }
  .register-link {
    margin-top: 1rem;
    color: white;
  }
  .register-link a {
    color: #d8b4fe;
    font-weight: 600;
  }
</style>

<div class="login-container">
  <form class="card" method="POST" action="/login">
    <h2>Login</h2>
    {#if form?.message}
      <p class="form-error">{form.message}</p>
    {/if}
    <input type="email" name="email" value={form?.email ?? ''} placeholder="Email" autocomplete="email" required />
    <input type="password" name="password" placeholder="Password" autocomplete="current-password" required />
    <button type="submit">Sign In</button>
  </form>
  <p class="register-link">Belum punya akun? <a href="/register">Daftar</a></p>
</div>
