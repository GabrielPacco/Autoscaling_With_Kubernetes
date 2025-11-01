<script setup lang="ts">
import { ref, watch } from "vue";
import { listMediaPaged, createJob, createMedia } from "../api";
import { VDataTableServer } from 'vuetify/labs/VDataTable'

const items = ref<any[]>([]);
const q = ref("");
const loading = ref(false);
const totalItems = ref(0);
const options = ref({} as any);
const snackbar = ref(false);
const snackbarText = ref("");
const dialog = ref(false);
const newMediaFilename = ref("");

const headers = [
  { title: 'ID', key: 'id', align: 'start' },
  { title: 'Nombre', key: 'filename', align: 'start' },
  { title: 'Tamaño', key: 'size', align: 'end' },
  { title: 'MIME', key: 'mime', align: 'start' },
  { title: 'Acciones', key: 'actions', sortable: false, align: 'center' },
];

watch(options, load, { deep: true });

async function load(){
  loading.value = true;
  const { page, itemsPerPage } = options.value;
  const res = await listMediaPaged(q.value, page, itemsPerPage);
  items.value = res.items;
  totalItems.value = res.total;
  loading.value = false;
}

async function makeJob(id:number){
  await createJob(id,"transcode",{preset:"fast"});
  snackbarText.value = "Job creado ✔";
  snackbar.value = true;
}

async function quickAdd(){
  if (!newMediaFilename.value) return;
  await createMedia({ filename: newMediaFilename.value, size: 2048, mime: "video/mp4" });
  dialog.value = false;
  newMediaFilename.value = "";
  load();
}
</script>

<template>
  <v-container>
    <v-card>
      <v-card-title>
        Media
        <v-spacer></v-spacer>
        <v-text-field
          v-model="q"
          append-icon="mdi-magnify"
          label="Buscar"
          single-line
          hide-details
          @keyup.enter="load"
        ></v-text-field>
        <v-btn color="primary" dark class="ml-4" @click="dialog = true">Añadir (demo)</v-btn>
      </v-card-title>
      <v-data-table-server
        v-model:items-per-page="options.itemsPerPage"
        :headers="headers"
        :items="items"
        :items-length="totalItems"
        :loading="loading"
        :options.sync="options"
        @update:options="options = $event"
      >
        <template v-slot:[`item.actions`="{ item }"]>
          <v-btn small color="primary" @click="makeJob(item.id)">Crear Job</v-btn>
        </template>
      </v-data-table-server>
    </v-card>

    <v-snackbar v-model="snackbar" :timeout="3000">
      {{ snackbarText }}
      <template v-slot:actions>
        <v-btn color="blue" variant="text" @click="snackbar = false">Cerrar</v-btn>
      </template>
    </v-snackbar>

    <v-dialog v-model="dialog" max-width="500px">
      <v-card>
        <v-card-title>Añadir nuevo medio</v-card-title>
        <v-card-text>
          <v-text-field v-model="newMediaFilename" label="Nombre de archivo"></v-text-field>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn text @click="dialog = false">Cancelar</v-btn>
          <v-btn color="primary" @click="quickAdd">Añadir</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

  </v-container>
</template>
