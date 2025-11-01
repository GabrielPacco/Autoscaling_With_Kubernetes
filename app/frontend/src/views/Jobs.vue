<template>
  <v-container>
    <v-row>
      <v-col cols="12">
        <h1 class="text-h4 mb-4">Jobs</h1>
      </v-col>
    </v-row>

    <v-row>
      <v-col cols="12" class="text-right">
        <v-btn color="primary" @click="showCreateDialog = true">
          <v-icon left>mdi-plus</v-icon>
          Create Job
        </v-btn>
      </v-col>
    </v-row>

    <v-row>
      <v-col cols="12">
        <v-data-table
          :headers="headers"
          :items="jobs"
          :loading="loading"
          :items-per-page="20"
          class="elevation-1"
        >
          <template v-slot:item.status="{ item }">
            <v-chip :color="getStatusColor(item.status)" small>
              {{ item.status }}
            </v-chip>
          </template>
          <template v-slot:item.created_at="{ item }">
            {{ new Date(item.created_at).toLocaleString() }}
          </template>
        </v-data-table>
      </v-col>
    </v-row>

    <v-dialog v-model="showCreateDialog" max-width="500px">
      <v-card>
        <v-card-title>Create Job</v-card-title>
        <v-card-text>
          <v-form @submit.prevent="createJob">
            <v-text-field
              v-model.number="newJob.media_id"
              label="Media ID"
              type="number"
              required
            ></v-text-field>
            <v-text-field
              v-model="newJob.type"
              label="Job Type"
              required
            ></v-text-field>
            <v-textarea
              v-model="newJob.params"
              label="Parameters (JSON)"
              rows="3"
            ></v-textarea>
          </v-form>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn text @click="showCreateDialog = false">Cancel</v-btn>
          <v-btn color="primary" @click="createJob" :loading="creating">Create</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { api } from '../api'

const jobs = ref<any[]>([])
const loading = ref(false)
const showCreateDialog = ref(false)
const creating = ref(false)

const newJob = ref({
  media_id: 0,
  type: 'transcode',
  params: '{}',
})

const headers = [
  { title: 'ID', key: 'id' },
  { title: 'Media ID', key: 'media_id' },
  { title: 'Type', key: 'type' },
  { title: 'Status', key: 'status' },
  { title: 'Created', key: 'created_at' },
]

async function loadJobs() {
  loading.value = true
  try {
    const response = await api.getJobs()
    jobs.value = response.items
  } catch (error) {
    console.error('Failed to load jobs:', error)
  } finally {
    loading.value = false
  }
}

async function createJob() {
  creating.value = true
  try {
    await api.createJob(newJob.value)
    showCreateDialog.value = false
    newJob.value = { media_id: 0, type: 'transcode', params: '{}' }
    await loadJobs()
  } catch (error) {
    console.error('Failed to create job:', error)
  } finally {
    creating.value = false
  }
}

function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    queued: 'blue',
    running: 'orange',
    done: 'green',
    failed: 'red',
  }
  return colors[status] || 'grey'
}

onMounted(() => {
  loadJobs()
})
</script>
