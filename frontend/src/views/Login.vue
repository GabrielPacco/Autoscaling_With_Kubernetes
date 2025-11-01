<script setup lang="ts">
import { ref } from "vue";
import { login, register } from "../api";
import { useStore } from "../store";
import { useRouter } from "vue-router";

const router = useRouter();
const { saveToken } = useStore();

const email = ref("a@a.com");
const password = ref("123456");
const error = ref<string | null>(null);
const success = ref<string | null>(null);
const loading = ref(false);

async function doLogin() {
  error.value = null; success.value = null; loading.value = true;
  try {
    const res = await login(email.value, password.value);
    saveToken(res.access_token);
    success.value = "¡Login correcto! Redirigiendo…";
    setTimeout(()=>router.push("/media"), 300);
  } catch (e: any) {
    error.value = parseErr(e);
  } finally { loading.value = false; }
}
async function doRegister() {
  error.value = null; success.value = null; loading.value = true;
  try {
    await register(email.value, password.value);
    await doLogin();
  } catch (e:any) {
    error.value = parseErr(e);
  } finally { loading.value = false; }
}

function parseErr(e:any){
  try {
    const msg = e?.message ?? String(e);
    if (msg.includes("Failed to fetch")) return "No se pudo conectar al backend. Revisa VITE_API_BASE y CORS.";
    return msg;
  } catch { return "Error inesperado"; }
}
</script>

<template>
  <v-container class="fill-height" fluid>
    <v-row align="center" justify="center">
      <v-col cols="12" sm="8" md="6">
        <v-card class="elevation-12 pa-4">
          <v-card-title class="text-center">
            <v-icon size="64" color="primary">mdi-login</v-icon>
            <h1 class="text-h4 mt-2">Login</h1>
          </v-card-title>
          <v-card-text>
            <v-form @submit.prevent="doLogin">
              <v-text-field
                label="Email"
                v-model="email"
                prepend-inner-icon="mdi-account"
                type="email"
                variant="outlined"
                class="mb-4"
              ></v-text-field>
              <v-text-field
                label="Password"
                v-model="password"
                prepend-inner-icon="mdi-lock"
                type="password"
                variant="outlined"
                class="mb-4"
              ></v-text-field>
              <v-alert v-if="success" type="success" dense class="mb-4">{{ success }}</v-alert>
              <v-alert v-if="error" type="error" dense class="mb-4">{{ error }}</v-alert>
              <v-btn type="submit" color="primary" :loading="loading" block size="large">Login</v-btn>
            </v-form>
          </v-card-text>
          <v-card-actions class="justify-center">
            <v-btn :loading="loading" @click="doRegister" variant="text">Register</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
