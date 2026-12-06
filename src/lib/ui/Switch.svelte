<!-- An on/off switch, its state also said in words (« Oui » / « Non »). -->
<script lang="ts">
  type Props = {
    label: string
    checked: boolean
    onchange: (checked: boolean) => void
    testid?: string
  }

  let { label, checked, onchange, testid }: Props = $props()
</script>

<button
  type="button"
  class="toggle pressable"
  role="switch"
  aria-checked={checked}
  data-testid={testid}
  onclick={() => onchange(!checked)}
>
  <span class="track" aria-hidden="true"><span class="thumb"></span></span>
  <span class="label">{label}</span>
  <!-- Also said in words: colour and position alone are hard to read up close. -->
  <span class="state" aria-hidden="true">{checked ? 'Oui' : 'Non'}</span>
</button>

<style>
  .toggle {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: var(--touch-min);
    padding: 6px 4px;
    border: none;
    background: none;
    color: var(--color-text);
    font-size: var(--text-secondary);
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
  }

  .label {
    flex: 1;
  }

  .state {
    flex: none;
    font-weight: 700;
  }

  .track {
    flex: none;
    position: relative;
    width: 52px;
    height: 32px;
    border-radius: 999px;
    background: var(--color-border-strong);
    transition: background-color var(--duration-press) var(--ease-out);
  }

  .thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 3px rgba(15, 27, 45, 0.3);
    transition: transform var(--duration-enter) var(--ease-out);
  }

  [aria-checked='true'] .track {
    background: var(--color-primary);
  }

  [aria-checked='true'] .thumb {
    transform: translateX(20px);
  }
</style>
