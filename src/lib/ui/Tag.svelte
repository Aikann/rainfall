<script lang="ts">
  import type { Snippet } from 'svelte'

  type Props = {
    tone?: 'primary' | 'neutral' | 'success'
    children: Snippet
  }

  let { tone = 'primary', children }: Props = $props()
</script>

<span class="tag {tone}">{@render children()}</span>

<style>
  .tag {
    display: inline-block;
    align-self: flex-start;
    padding: 0.1rem 0.4rem;
    border-radius: var(--radius-tag);
    font-size: var(--text-small);
    font-weight: 700;
    line-height: 1.3;
  }

  .primary {
    color: var(--color-primary);
    background: var(--color-primary-tint);
  }

  .neutral {
    color: var(--color-text-muted);
    background: var(--color-track);
  }

  .success {
    color: var(--color-success);
    background: #dcefe2;
  }
</style>
