<script setup lang="ts">
import { useRouter } from "vue-router";
import { useStore } from "../store";
const router = useRouter();
const { isAuthed, logout } = useStore();

function go(path: string){ router.push(path); }
function doLogout(){ logout(); router.push("/login"); }
</script>

<template>
  <header class="wrap">
    <div class="brand" @click="go('/media')">Media Jobs</div>
    <nav class="links">
      <button class="pill" @click="go('/media')">Media</button>
      <button class="pill" @click="go('/jobs')">Jobs</button>
    </nav>
    <div class="spacer"></div>
    <button class="pill accent" v-if="isAuthed" @click="doLogout">Logout</button>
    <button class="pill" v-else @click="go('/login')">Login</button>
  </header>
</template>

<style scoped>
.wrap{
  display:flex; align-items:center; gap:12px;
  padding:12px 16px; position:sticky; top:0; z-index:10;
  backdrop-filter: blur(6px);
  background: rgba(255,255,255,0.45);
  border-bottom: 1px solid rgba(255,255,255,0.6);
}
.brand{ font-weight: 800; cursor: pointer; color:#0f172a; }
.links{ display:flex; gap:8px; }
.spacer{ flex:1; }
.pill{
  padding:8px 14px; border-radius: 999px; border:1px solid #e5e7eb;
  background: white; cursor:pointer; transition: transform .06s ease, box-shadow .06s ease;
}
.pill:hover{ transform: translateY(-1px); box-shadow: 0 6px 16px rgba(0,0,0,.08); }
.pill.accent{ background:#0ea5e9; border-color:#0ea5e9; color:white; }
.pill.accent:hover{ box-shadow: 0 8px 20px rgba(14,165,233,.35); }
</style>
