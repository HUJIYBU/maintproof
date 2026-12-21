# Applying to Codex for Open Source with MaintProof

This page is practical preparation, not legal or eligibility advice. Program details were checked against OpenAI's public pages on **2026-12-21** (UTC+8). Pages and terms can change, so read the official sources before acting:

- [Official program page](https://developers.openai.com/community/codex-for-oss)
- [Official application form](https://openai.com/form/codex-for-oss/)
- [Codex for Open Source Program Terms](https://developers.openai.com/codex/codex-for-oss-terms) — linked from the official form; follow the live link there if its address changes.

MaintProof is independent and not affiliated with or endorsed by OpenAI. It does not submit the form, contact the program, or predict the outcome.

## What the official pages say

The developer page describes Codex for Open Source as support for the maintainers behind open-source software. At the time of checking, it listed these benefits for selected maintainers:

- **Six months of ChatGPT Pro with Codex** for coding, triage, review, and maintainer workflows.
- **Conditional Codex Security access** for repositories that need deeper security coverage, reviewed case by case.
- **API credits** through the Codex Open Source Fund for projects using Codex in pull request review, maintainer automation, release workflows, or other core open-source work.

The page asks: *“If you're a core maintainer or run a widely used public project, apply.”* It also says that projects which do not fit those criteria but play an important role in the ecosystem can apply and explain why. The official Chinese description says reviewers prioritise projects with real usage, broad adoption, or clear ecosystem importance, and look at indicators such as repository usage, ecosystem importance, and evidence of active maintenance.

Selection is discretionary. There is no MaintProof-measured threshold that guarantees acceptance, and creating a new repository does not by itself establish usage or ecosystem importance.

## Official form fields observed

On 2026-12-21, the public English form at the official link above displayed these required fields:

| Field | Notes from the form |
| --- | --- |
| First name | Required. |
| Last name | Required. |
| Email | Use the email associated with your ChatGPT account. |
| Public profile URL | Confirm your profile visibility is public. The form's example is GitHub. |
| Public repository URL | Confirm the repository is public. |
| Describe your role | Choose **Primary maintainer** or **Core maintainer**. |

The form also stated that applications are reviewed on a rolling basis and selected applicants are notified by email, and that submitting means agreeing to the program terms. Forms can change or show follow-up questions; if yours differs, answer the live form truthfully.

MaintProof does not fill in your name, email, profile URL, or role, and does not claim to know your permissions. Those are yours to confirm.

## A truthful application workflow

1. **Check that the basics are real.** Your repository should be public, have a recognized open-source license if you have the rights to add one, and show the work you actually do. Use the live program page for the current terms.
2. **Choose the repository you actually maintain.** The program asks about your role. Do not list a repository where you only contributed a small fix or where you cannot substantiate a core maintainer role.
3. **Generate a current snapshot.**

   ```bash
   npx github:HUJIYBU/maintproof https://github.com/owner/repo --output brief.md
   ```

4. **Verify every public figure.** Open the repository and the queries recorded in JSON output if the brief matters to your application. Confirm the snapshot is recent and explain any unusual cadence (for example, release-based maintenance or an external issue tracker).
5. **Fill the applicant-only gaps.** The brief always leaves three areas for you:
   - **Usage or adoption:** package download stats, dependents, named integrations, user reports, deployments, tutorials, or other links you can verify. Stars alone are weak.
   - **Ecosystem importance:** one concrete dependency, standard, workflow, or community that relies on the project, with a link or specific example.
   - **Role:** primary or core maintainer with the access you claim. MaintProof cannot see private permissions.
6. **Edit the summary if a prose field asks for one.** Replace every bracketed placeholder. Delete any claim you cannot support. Stay under the field's character limit (the starter targets 500).
7. **Submit the official form yourself.** Check the profile and repository URLs from a logged-out browser to confirm they are public. Keep a copy of what you submitted and the snapshot date.

## How MaintProof helps — and where it stops

MaintProof is useful for gathering a consistent, checkable snapshot and for noticing gaps such as a missing license, no recent default-branch commits, no visible review trail, or missing community files. It also keeps you from accidentally treating stars as proof of adoption.

It does **not**:

- replace maintainer judgement about what evidence is relevant;
- collect package downloads, dependents, citations, or private adoption;
- verify that you have write access;
- assess the quality or security of your code;
- decide whether your project fits the program;
- submit or send anything.

Three public checks are MaintProof's own heuristics. A "Supported" label means the public data meets that stated heuristic on the snapshot date. "Limited" or "Partial" means public evidence is thin according to that heuristic, not that the program has rejected you. "Applicant input" does not mean anything is wrong; it means the item is outside what this tool can verify.

## Before you claim impact

- Do not inflate, buy, or coordinate fake stars, forks, contributors, or downloads.
- Do not describe private conversations, adoption, or affiliations you cannot substantiate.
- Do not copy the sample brief as if it described your project.
- Do not imply that using MaintProof creates a partnership with OpenAI or GitHub.
- If a fact changed after your snapshot, regenerate the brief or note the change.

Real maintained projects with modest numbers can still have a compelling ecosystem story. MaintProof tries to make that story easier to support with evidence — not to invent one.
