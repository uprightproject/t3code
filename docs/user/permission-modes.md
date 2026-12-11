# Permission modes

Permission modes control when an agent must ask for your approval before running commands or editing files. Set the mode per thread from the composer (`mod+shift+a` or the model picker's **Permissions** menu).

Configure the default for new threads in **Settings → Threads → New threads → Permissions** (default: **Full access**; projects can override). Administrators can cap available modes with a [managed policy](./managed-policy.md#permission-modes).

| Mode                  | Behavior                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------- |
| **Supervised**        | Requests approval for commands and file changes.                                          |
| **Auto-accept edits** | Approves file edits automatically; commands and other actions may still ask.              |
| **Auto**              | Uses the provider's automatic review to approve routine actions and ask about risky ones. |
| **Full access**       | Runs commands and edits without approval prompts.                                         |

Permission modes never stop an agent from asking clarifying questions. Subagent approval requests appear in the parent conversation with the subagent's name so you can approve without switching threads.

## Automatically approve matching commands

Select **Auto** on the thread to use the provider's regular Auto behavior plus a shared T3 reviewer. When a provider asks T3 to approve a shell command, the reviewer can approve it once if the whole action matches your rules. You can still answer the prompt yourself. Uncertain decisions, model errors, and timeouts leave it open.

In **Settings → Threads → Command approval rules**, choose an environment and a decision provider. Select **Add allow rule**, describe which commands to allow, and pick a scope.

- **Session** applies to one provider session. It appears in the picker after its thread starts a provider. A replacement session in the same thread needs its own rule.
- **Repository** includes checkouts with the same Git origin in this environment. For a project without a known Git origin, the rule applies to that project and its worktrees.
- **Global** applies across this environment. Existing rules without an explicit scope are global.

For example, select the session for your release thread, enter “Allow dispatching the deploy workflow for acme/demo via GitHub Actions,” and save. To suspend that rule, turn off **Enabled** and save. To clear all rules for the environment, set the decision provider to **Off** and save.

Set `EEVO_API_KEY` in the server environment for Eevo, or `TYPESAFE_API_KEY` for Jev. You can also configure the reviewer in the host server's `userdata/settings.json`:

```json
{
  "commandApprovalReview": {
    "provider": "eevo",
    "rules": ["Allow publishing this project's built images to the Hugging Face Space acme/demo."]
  }
}
```

Use `"provider": "jev"` to select Jev. The default models are `eevo-1` and `jev-latest`. To pin a model version, set `model` alongside `provider`. Replace the example destination with your own. The rules apply to Auto turns started in this environment, including from remote clients. The selected model receives your rules, the command details, and the workspace path. Approval requires the model to choose approve with at least 90% probability. Set `commandApprovalReview` to `null` to turn it off.

T3 can review command requests from Codex CLI, Claude Code, OpenCode, and ACP agents that execute their own shell commands when the adapter has the command and can grant a single execution. Other requests continue through the usual approval flow, including Git hook confirmations, file changes, and requests to grant broader permissions. Providers may also approve or block actions internally before they reach T3.

## Git push hooks below Full access

When an agent below **Full access** opens a PR using T3 Code's built-in pull request tool and the push would execute local Git hooks (`pre-push`, `reference-transaction`, or `hook.<name>.command`), T3 Code prompts you every time—naming the branch and hook files/commands—before pushing.

- Declining cancels the push. There is no "always allow" option, and Plan mode prompts too.
- Providers that can't show this prompt push without running hooks and inform the agent.
- Direct shell commands (`git push`, `gh pr create`) follow the provider's normal command approval rules instead.

## Provider differences

Providers enforce permissions differently, and some read-only actions proceed even in **Supervised**:

- **Auto mode**: Supported by Codex, Claude, Grok Build, Antigravity (account-dependent; falls back to Supervised if unavailable), Muse Code, and fx. Providers without an equivalent (including OpenCode) fall back to asking.
- **Claude**: In **Auto**, asks about actions its review leaves open (unavailable if disabled in Claude settings or by the model). In **Full access**, Claude's own settings can still require approval or block dangerous removals. While an approval is pending, typing a reply declines it with feedback directly to that agent or subagent.
- **Codex**: In **Full access**, skips dangerous-command prompts, though managed network restrictions can still prompt unless commands were allowed for the session.
- **Grok Build**: Restricted modes enable the SDK sandbox where supported. See the [Windows permission limits](./providers-grok.md#capabilities-and-limits).
- **fx**: No **Auto-accept edits**; **Full access** requires fx 0.0.14+ (otherwise falls back to Supervised).
- **Muse Code**: No **Auto-accept edits** (falls back to Supervised).
- **Kiro**: Only **Supervised** and **Full access** (other modes fall back to Supervised). In Supervised, Kiro also asks you to review turn file changes; see [Kiro](./providers-kiro.md#permission-modes).
- **Antigravity**: May still send native approval prompts in **Full access**.
- **ACP Registry agents**: T3 Code answers their approval requests according to the selected mode; see [ACP Registry permissions](./providers-acp.md#permissions-and-terminals).

See the [provider guides](./install.md#providers) for provider-specific setup and limits.
