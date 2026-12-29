package cli

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

var client = &http.Client{Timeout: 20 * time.Second}

type createPasteResponse struct {
	URL string `json:"url"`
}

type apiError struct {
	Message string `json:"message"`
}

func runShare(args []string, stdin io.Reader, stdout io.Writer, stderr io.Writer, baseURL string) int {
	content, err := readShareInput(args, stdin)
	if err != nil {
		return fail(stderr, err.Error())
	}

	request, err := http.NewRequest(http.MethodPost, baseURL+"/api/link", strings.NewReader(content))
	if err != nil {
		return fail(stderr, fmt.Sprintf("creating share request: %v", err))
	}
	request.Header.Set("Content-Type", "text/plain; charset=utf-8")

	response, err := client.Do(request)
	if err != nil {
		return fail(stderr, fmt.Sprintf("sharing document: %v", err))
	}
	defer response.Body.Close()

	if response.StatusCode != http.StatusCreated {
		return fail(stderr, responseError(response))
	}

	var result createPasteResponse
	if err := json.NewDecoder(response.Body).Decode(&result); err != nil {
		return fail(stderr, fmt.Sprintf("reading share response: %v", err))
	}
	if result.URL == "" {
		return fail(stderr, "share response did not include a URL")
	}

	if _, err := fmt.Fprintln(stdout, result.URL); err != nil {
		return fail(stderr, fmt.Sprintf("writing share URL: %v", err))
	}
	return 0
}

func fetchMarkdown(documentURL string) (string, error) {
	response, err := client.Get(documentURL)
	if err != nil {
		return "", fmt.Errorf("fetching %s: %w", documentURL, err)
	}
	defer response.Body.Close()

	if response.StatusCode != http.StatusOK {
		return "", fmt.Errorf("fetching %s: %s", documentURL, responseError(response))
	}

	limited := io.LimitReader(response.Body, maxRemoteDocumentBytes+1)
	content, err := io.ReadAll(limited)
	if err != nil {
		return "", fmt.Errorf("reading %s: %w", documentURL, err)
	}
	if len(content) > maxRemoteDocumentBytes {
		return "", fmt.Errorf("document exceeds %d MiB", maxRemoteDocumentBytes/(1024*1024))
	}
	return requireContent(content)
}

func responseError(response *http.Response) string {
	body, _ := io.ReadAll(io.LimitReader(response.Body, 64*1024))
	var details apiError
	if json.Unmarshal(body, &details) == nil && details.Message != "" {
		return details.Message
	}
	if message := strings.TrimSpace(string(body)); message != "" {
		return fmt.Sprintf("server returned %s: %s", response.Status, message)
	}
	return fmt.Sprintf("server returned %s", response.Status)
}
