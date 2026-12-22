import { createRouter, createWebHashHistory } from "vue-router"
import OverviewView from "@/views/OverviewView.vue"
import GalleryView from "@/views/GalleryView.vue"
import JudgesView from "@/views/JudgesView.vue"
import EvidenceView from "@/views/EvidenceView.vue"
import ReviewView from "@/views/ReviewView.vue"
import SetupView from "@/views/SetupView.vue"
import NotFoundView from "@/views/NotFoundView.vue"

// Hash history keeps the static report working from file:// and any sub-folder.
const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: "/", name: "overview", component: OverviewView, meta: { navKey: "navOverview" } },
    { path: "/gallery", name: "gallery", component: GalleryView, meta: { navKey: "navGallery" } },
    { path: "/judges", name: "judges", component: JudgesView, meta: { navKey: "navJudges" } },
    { path: "/evidence", name: "evidence", component: EvidenceView, meta: { navKey: "navEvidence" } },
    { path: "/review", name: "review", component: ReviewView, meta: { navKey: "navReview" } },
    { path: "/setup", name: "setup", component: SetupView, meta: { navKey: "navSetup" } },
    { path: "/:pathMatch(.*)*", name: "not-found", component: NotFoundView, meta: { navKey: "notFoundTitle" } },
  ],
})

export default router
