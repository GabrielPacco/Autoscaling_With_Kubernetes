<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useStore } from "../store";
const router = useRouter();
const { isAuthed, logout } = useStore();

const drawer = ref(false);

function go(path: string) {
  router.push(path);
}
function doLogout() {
  logout();
  router.push("/login");
}
</script>

<template>
  <v-app-bar app color="primary" dark>
    <v-app-bar-nav-icon @click.stop="drawer = !drawer"></v-app-bar-nav-icon>
    <v-app-bar-title class="brand" @click="go('/media')">Media Jobs</v-app-bar-title>
    <v-spacer></v-spacer>
    <v-menu>
      <template v-slot:activator="{ props }">
        <v-btn icon v-bind="props">
          <v-icon>mdi-account-circle</v-icon>
        </v-btn>
      </template>
      <v-list>
        <v-list-item v-if="isAuthed" @click="doLogout">
          <v-list-item-title>Logout</v-list-item-title>
        </v-list-item>
        <v-list-item v-else @click="go('/login')">
          <v-list-item-title>Login</v-list-item-title>
        </v-list-item>
      </v-list>
    </v-menu>
  </v-app-bar>

  <v-navigation-drawer v-model="drawer" app>
    <v-list-item link title="Media" @click="go('/media')"></v-list-item>
    <v-list-item link title="Jobs" @click="go('/jobs')"></v-list-item>
  </v-navigation-drawer>
</template>

<style scoped>
.brand {
  cursor: pointer;
}
</style>
