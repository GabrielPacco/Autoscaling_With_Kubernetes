<template>
  <v-container>
    <v-row>
      <v-col cols="12">
        <h1 class="text-h4 mb-4">Media Assets</h1>
      </v-col>
    </v-row>

    <v-row>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="searchQuery"
          label="Search media"
          prepend-icon="mdi-magnify"
          clearable
          @input="searchMedia"
        ></v-text-field>
      </v-col>
      <v-col cols="12" md="6" class="text-right">
        <v-btn color="primary" @click="showCreateDialog = true">
          <v-icon left>mdi-plus</v-icon>
          Create Media
        </v-btn>
      </v-col>
    </v-row>

    <v-row>
      <v-col cols="12">
        <v-data-table
          :headers="headers"
          :items="media"
          :loading="loading"
          :items-per-page="20"
          class="elevation-1"
        >
          <template v-slot:item.size="{ item }">
            {{ formatBytes(item.size) }}
          </template>
          <template v-slot:item.created_at="{ item }">
            {{ new Date(item.created_at).toLocaleString() }}
          </template>
        </v-data-table>
      </v-col>
    </v-row>

    <v-dialog v-model="showCreateDialog" max-width="500px">
      <v-card>
        <v-card-title>Create Media Asset</v-card-title>
        <v-card-text>
          <v-form @submit.prevent="createMedia">
            <v-text-field
              v-model="newMedia.filename"
              label="Filename"
              required
            ></v-text-field>
            <v-text-field
              v-model.number="newMedia.size"
              label="Size (bytes)"
              type="number"
              required
            ></v-text-field>
            <v-text-field
              v-model="newMedia.mime"
              label="MIME Type"
              required
            ></v-text-field>
          </v-form>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn text @click="showCreateDialog = false">Cancel</v-btn>
          <v-btn color="primary" @click="createMedia" :loading="creating">Create</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { api } from '../api'

const media = ref<any[]>([])
const loading = ref(false)
const searchQuery = ref('')
const showCreateDialog = ref(false)
const creating = ref(false)

const newMedia = ref({
  filename: '',
  size: 0,
  mime: 'application/octet-stream',
})

const headers = [
  { title: 'ID', key: 'id' },
  { title: 'Filename', key: 'filename' },
  { title: 'Size', key: 'size' },
  { title: 'MIME Type', key: 'mime' },
  { title: 'Created', key: 'created_at' },
]

async function loadMedia() {
  loading.value = true
  try {
    const response = await api.getMedia(1, 20, searchQuery.value)
    media.value = response.items
  } catch (error) {
    console.error('Failed to load media:', error)
  } finally {
    loading.value = false
  }
}

async function searchMedia() {
  await loadMedia()
}

async function createMedia() {
  creating.value = true
  try {
    await api.createMedia(newMedia.value)
    showCreateDialog.value = false
    newMedia.value = { filename: '', size: 0, mime: 'application/octet-stream' }
    await loadMedia()
  } catch (error) {
    console.error('Failed to create media:', error)
  } finally {
    creating.value = false
  }
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
}

onMounted(() => {
  loadMedia()
})
</script>
