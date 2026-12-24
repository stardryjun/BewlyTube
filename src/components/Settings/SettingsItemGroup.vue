<script setup lang="ts">
/**
 * A titled group of settings rendered as its own frosted panel — the source repo's
 * `SettingsItemGroup`. Every sub-section gets its own card so long pages stay scannable.
 */
defineProps<{
  title?: string
  desc?: string
}>()
</script>

<template>
  <section class="group">
    <h3 v-if="title" class="group__title">
      {{ title }}
    </h3>
    <p v-if="desc" class="group__desc">
      {{ desc }}
    </p>

    <div class="group__panel">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.group + .group {
  margin-top: 20px;
}

.group__title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--bwt-text-1);
}

.group__desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--bwt-text-2);
}

/* No `backdrop-filter` here, and that is deliberate. The source repo's group panel is a flat
   `--bwt-fill-alt` card, and a second blur stacked on top of the settings panel's own blur
   compounds into mush. It also matters functionally: `backdrop-filter` creates a stacking
   context, which trapped the Select dropdown inside its own group so later groups painted
   over it. */
.group__panel {
  margin-top: 8px;
  padding: 0 16px;
  /* The border is what keeps the card legible in *both* themes: `--bwt-fill-alt` is white
     on white in light mode and grey on grey in dark mode, so the fill alone cannot carry
     the separation (docs/02 §6). */
  border: 1px solid var(--bwt-border-color);
  border-radius: var(--bwt-radius);
  background: var(--bwt-fill-alt);
  box-shadow: var(--bwt-shadow-1);
}

/* The panel already separates the rows, so the first one needs no divider */
.group__panel :deep(.settings-item:first-child) {
  border-top: none;
}
</style>
