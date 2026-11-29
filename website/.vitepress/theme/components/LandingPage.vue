<script setup lang="ts">
// The home page: the general problem first, then release flows.
import { withBase } from 'vitepress';
import ReleaseDiagrams from './ReleaseDiagrams.vue';
</script>

<template>
  <div class="lp">
    <section class="lp-section hero">
      <div class="lp-wrap">
        <p class="lp-eyebrow">Versioning and releases for monorepos</p>
        <h1 class="lp-h1">
          Release a monorepo <em>without editing versions by hand</em>.
        </h1>
        <div class="row">
          <div>
            <p class="lp-lede">
              One change can touch several packages and everything that depends
              on them. Working out each new version, writing each changelog and
              publishing in the right order by hand is slow and easy to get
              wrong.
            </p>
            <p class="lp-p">
              With VersionFlow, you describe each change once, in a changeset.
              <code>versionflow version</code> bumps the packages your
              changesets name and any dependents that need a new version, and
              writes the changelogs. <code>versionflow publish</code> publishes
              them in dependency order.
            </p>
          </div>
          <div>
            <div class="lp-actions">
              <a
                class="lp-btn brand"
                :href="withBase('/introduction/getting-started')"
                >Get started</a
              >
              <a
                class="lp-btn alt"
                :href="withBase('/migrating-from-changesets')"
                >Coming from Changesets?</a
              >
            </div>
            <p class="note">
              Inspired by Changesets.
              <a :href="withBase('/vs-changesets')">How they compare</a>
            </p>
          </div>
        </div>
      </div>
    </section>

    <section class="lp-section lp-band">
      <div class="lp-wrap">
        <h2 class="lp-h2">Run more than one release flow in one repo</h2>
        <p class="lp-p intro">
          A flow owns a set of packages, the branches they release from and the
          npm dist-tags they publish under. A stable flow releases plain SemVer
          from one branch. A prerelease flow adds stages, such as nightly and
          beta, each on its own branch. Flows release independently, so a beta
          of one package never holds back a stable release of another.
        </p>
        <ReleaseDiagrams />
      </div>
    </section>
  </div>
</template>

<style scoped>
.hero {
  padding-top: 80px;
}
.row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 32px;
  align-items: end;
}
@media (max-width: 860px) {
  .row {
    grid-template-columns: minmax(0, 1fr);
  }
}
.lp-p code {
  font-family: var(--vp-font-family-mono);
  font-size: 0.9em;
  color: var(--vp-c-text-1);
  background: var(--vp-c-default-soft);
  border-radius: 4px;
  padding: 2px 5px;
}
.note {
  margin: 14px 0 0;
  font-size: 14px;
  color: var(--vp-c-text-3);
}
.note a {
  color: var(--vp-c-brand-1);
  font-weight: 500;
}
.note a:hover {
  text-decoration: underline;
}
.intro {
  margin-bottom: 28px;
}
</style>
