<svelte:head>
	<title>Privacy Policy - mdless</title>
	<meta name="description" content="Privacy Policy for mdless, a markdown paste service." />
</svelte:head>

<div class="legal-container">
	<article class="legal-content markdown-body">
		<h1>Privacy Policy</h1>
		<p class="last-updated">Last updated: January 2025</p>

		<h2>The Short Version</h2>
		<p>
			We collect minimal data, don't track you, and don't sell your information. Your pastes are stored to provide the service, and that's it.
		</p>

		<h2>What We Collect</h2>

		<h3>Content You Upload</h3>
		<p>
			When you create a paste, we store the markdown content you provide. This is necessary to display your paste when someone visits the link.
		</p>

		<h3>Technical Information</h3>
		<p>
			We may collect basic technical information for rate limiting and abuse prevention:
		</p>
		<ul>
			<li><strong>IP addresses</strong> - Temporarily used for rate limiting (10 requests/minute). Not stored long-term.</li>
			<li><strong>Request timestamps</strong> - Used for rate limiting. Automatically deleted after the rate limit window.</li>
		</ul>

		<h2>What We Don't Collect</h2>
		<ul>
			<li>No analytics or tracking scripts</li>
			<li>No cookies (except if you save theme preference locally)</li>
			<li>No personal information unless you include it in your paste</li>
			<li>No third-party trackers</li>
			<li>No advertising</li>
		</ul>

		<h2>How We Store Data</h2>
		<p>
			Paste content is stored on Cloudflare's infrastructure (R2 for content, D1 for metadata). Data is stored in data centers that may be located in various countries.
		</p>

		<h2>Data Retention</h2>
		<p>
			Pastes are stored indefinitely unless removed for violating our terms or upon request. We do not currently offer automatic expiration, but may add this feature in the future.
		</p>

		<h2>Public Content</h2>
		<p>
			All pastes are publicly accessible via their unique URLs. Do not upload sensitive, private, or confidential information. Anyone with the link can view your paste.
		</p>

		<h2>Third Parties</h2>
		<p>
			We use Cloudflare for hosting and infrastructure. Their privacy policy applies to their processing of requests. We do not share your data with any other third parties.
		</p>

		<h2>Your Rights</h2>
		<p>
			You can request deletion of your paste by contacting us with the paste URL. Since pastes are anonymous, we cannot verify ownership, but we will consider removal requests on a case-by-case basis.
		</p>

		<h2>Children's Privacy</h2>
		<p>
			The Service is not intended for children under 13. We do not knowingly collect information from children.
		</p>

		<h2>Changes</h2>
		<p>
			We may update this policy occasionally. Check back for updates. Continued use after changes means you accept the new policy.
		</p>

		<h2>Contact</h2>
		<p>
			For privacy questions or data requests, please contact us at mdless.net.
		</p>
	</article>
</div>

<style>
	.legal-container {
		max-width: 750px;
		margin: 0 auto;
		padding: var(--space-8) var(--space-4);
	}

	.legal-content {
		line-height: var(--leading-relaxed);
	}

	.legal-content h1 {
		margin-bottom: var(--space-2);
	}

	.last-updated {
		color: var(--text-tertiary);
		font-size: var(--text-sm);
		margin-bottom: var(--space-8);
	}

	.legal-content h2 {
		margin-top: var(--space-8);
		margin-bottom: var(--space-3);
	}

	.legal-content h3 {
		margin-top: var(--space-4);
		margin-bottom: var(--space-2);
		font-size: var(--text-base);
	}

	.legal-content p {
		margin-bottom: var(--space-4);
	}

	.legal-content ul {
		margin-bottom: var(--space-4);
		padding-left: var(--space-6);
	}

	.legal-content li {
		margin-bottom: var(--space-2);
	}
</style>
