<script setup lang="ts">
import { onMounted, ref } from "vue";
import { listMediaPaged, createJob, createMedia } from "../api";

const items = ref<any[]>([]);
const q = ref("");
const page = ref(1);
const size = ref(10);
const msg = ref<string|null>(null);
const err = ref<string|null>(null);

async function load(){
  err.value=null; msg.value=null;
  const res = await listMediaPaged(q.value, page.value, size.value);
  items.value = res.items;
}
async function makeJob(id:number){
  await createJob(id,"transcode",{preset:"fast"});
  msg.value="Job creado ✔";
}
async function quickAdd(){
  const name = prompt("Nombre de archivo:", "archivo123.mp4");
  if(!name) return;
  await createMedia({ filename: name, size: 2048, mime: "video/mp4" });
  await load();
}
onMounted(load);
</script>

<template>
  <section>
    <h2>Media</h2>
    <div style="display:flex; gap:8px; margin:10px 0;">
      <input v-model="q" placeholder="buscar…" @keyup.enter="(page=1, load())" />
      <button class="btn" @click="(page=1, load())">Buscar</button>
      <button class="btn accent" @click="quickAdd">Añadir (demo)</button>
    </div>

    <table v-if="items.length" class="tbl">
      <thead>
        <tr><th>ID</th><th>Nombre</th><th>Tamaño</th><th>MIME</th><th>Acciones</th></tr>
      </thead>
      <tbody>
        <tr v-for="m in items" :key="m.id">
          <td>{{ m.id }}</td>
          <td>{{ m.filename }}</td>
          <td>{{ m.size }}</td>
          <td>{{ m.mime }}</td>
          <td><button class="btn accent" @click="makeJob(m.id)">Crear Job</button></td>
        </tr>
      </tbody>
    </table>
    <p v-else>Sin resultados.</p>
  </section>
</template>
