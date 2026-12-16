import { createApp } from "vue"
import "@fontsource-variable/cairo"
import "@fontsource-variable/jetbrains-mono"
import "@uiset/web/uiset.css"
import "@uiset/web"
import "./style.css"
import App from "./App.vue"
import router from "./router"

createApp(App).use(router).mount("#app")
