<script lang="ts">
  import { icons, type IconName } from './icons'

  type Props = {
    name: IconName
    /** Size in em, so icons follow the text size. */
    size?: number
    strokeWidth?: number
    /** Fill colour (e.g. a chosen star); none by default. */
    fill?: string
  }

  let { name, size = 1.4, strokeWidth = 2.2, fill = 'none' }: Props = $props()
</script>

<svg
  aria-hidden="true"
  focusable="false"
  viewBox="0 0 24 24"
  {fill}
  stroke="currentColor"
  stroke-width={strokeWidth}
  stroke-linecap="round"
  stroke-linejoin="round"
  style:width="{size}em"
  style:height="{size}em"
>
  {#each icons[name] as d (d)}
    <path {d} />
  {/each}
</svg>

<style>
  svg {
    flex: none;
    display: block;
  }
</style>
