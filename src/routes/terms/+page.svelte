<svelte:head>
	<title>Terms of Service - mdless</title>
	<meta name="description" content="Terms of Service for mdless, a markdown paste service." />
</svelte:head>

<div class="legal-container">
	<article class="legal-content markdown-body">
		<h1>Terms of Service</h1>
		<p class="last-updated">Last updated: January 2025</p>

		<h2>1. Acceptance of Terms</h2>
		<p>
			By using mdless ("the Service"), you agree to these Terms of Service. If you don't agree, please don't use the Service.
		</p>

		<h2>2. Description of Service</h2>
		<p>
			mdless is a free markdown paste service that allows you to share markdown documents via shareable links. The Service is provided "as is" without warranties of any kind.
		</p>

		<h2>3. Acceptable Use</h2>
		<p>You agree not to use the Service to:</p>
		<ul>
			<li>Upload illegal content or content that violates others' rights</li>
			<li>Distribute malware, spam, or phishing content</li>
			<li>Upload content that is harmful, abusive, or harassing</li>
			<li>Attempt to disrupt or overload the Service</li>
			<li>Circumvent any rate limits or security measures</li>
		</ul>

		<h2>4. Content</h2>
		<p>
			You retain ownership of any content you upload. By using the Service, you grant us a license to store and serve your content to others via the generated links.
		</p>
		<p>
			We do not actively monitor content but reserve the right to remove any content that violates these terms or applicable law.
		</p>

		<h2>5. No Guarantee of Availability</h2>
		<p>
			Pastes may be removed at any time without notice. Do not use mdless as your only storage for important documents. We are not responsible for lost content.
		</p>

		<h2>6. Rate Limits</h2>
		<p>
			The Service enforces rate limits (currently 10 pastes per minute per IP) to ensure fair use. Excessive use may result in temporary or permanent restrictions.
		</p>

		<h2>7. DMCA and Takedowns</h2>
		<p>
			If you believe content on mdless infringes your copyright, please contact us with details of the infringing content and proof of ownership. We will review and remove infringing content promptly.
		</p>

		<h2>8. Limitation of Liability</h2>
		<p>
			The Service is provided free of charge and without warranty. We are not liable for any damages arising from your use of the Service, including but not limited to data loss, service interruptions, or security breaches.
		</p>

		<h2>9. Changes to Terms</h2>
		<p>
			We may update these terms at any time. Continued use of the Service after changes constitutes acceptance of the new terms.
		</p>

		<h2>10. Contact</h2>
		<p>
			For questions about these terms or to report abuse, please contact us at mdless.net.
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
