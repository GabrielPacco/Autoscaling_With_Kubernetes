<script setup lang="ts">
import { onMounted, ref } from "vue";
import { listJobs } from "../api";

const jobs = ref<any[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

const headers = [
  { title: 'ID', key: 'id', align: 'start' },
  { title: 'Status', key: 'status', align: 'start' },
  { title: 'Tipo', key: 'type', align: 'start' },
  { title: 'Media ID', key: 'media_id', align: 'start' },
];

async function load() {
  loading.value = true;
  error.value = null;
  try {
    jobs.value = await listJobs();
  } catch (e: any) {
    error.value = e.message ?? String(e);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <v-container>
    <v-card>
      <v-card-title>
        Jobs
        <v-spacer></v-spacer>
        <v-btn icon @click="load">
          <v-icon>mdi-refresh</v-icon>
        </v-btn>
      </v-card-title>
      <v-alert v-if="error" type="error" dense>{{ error }}</v-alert>
      <v-data-table
        :headers="headers"
        :items="jobs"
        :loading="loading"
        class="elevation-1"
      ></v-data-table>
    </v-card>
  </v-container>
</template>
