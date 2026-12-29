package cli

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const testMarkdown = "# Hello\n\nThis is **markdown**."

func TestRunReadsFileInsteadOfAvailableStdin(t *testing.T) {
	path := filepath.Join(t.TempDir(), "readme.md")
	if err := os.WriteFile(path, []byte(testMarkdown), 0o600); err != nil {
		t.Fatal(err)
	}

	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"--no-pager", path}, strings.NewReader("ignored stdin"), stdout, stderr)

	if exitCode != 0 {
		t.Fatalf("exit code = %d, stderr = %q", exitCode, stderr.String())
	}
	if !strings.Contains(stdout.String(), "Hello") {
		t.Fatalf("output did not contain rendered heading: %q", stdout.String())
	}
	if strings.Contains(stdout.String(), "\x1b[") {
		t.Fatalf("non-terminal output contained ANSI escapes: %q", stdout.String())
	}
}

func TestRunReadsStdinWithoutArguments(t *testing.T) {
	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"--no-pager"}, strings.NewReader(testMarkdown), stdout, stderr)

	if exitCode != 0 {
		t.Fatalf("exit code = %d, stderr = %q", exitCode, stderr.String())
	}
	if !strings.Contains(stdout.String(), "This is **markdown**.") {
		t.Fatalf("output did not contain markdown body: %q", stdout.String())
	}
}

func TestRunRejectsEmptyInput(t *testing.T) {
	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"--no-pager"}, strings.NewReader("  \n"), stdout, stderr)

	if exitCode == 0 {
		t.Fatal("expected a non-zero exit code")
	}
	if !strings.Contains(stderr.String(), "input is empty") {
		t.Fatalf("stderr = %q", stderr.String())
	}
}

func TestRunFetchesSlugFromRawEndpoint(t *testing.T) {
	server := markdownServer(t, "/raw/example")
	t.Setenv("MDLESS_BASE_URL", server.URL)

	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"--no-pager", "example"}, strings.NewReader(""), stdout, stderr)

	if exitCode != 0 {
		t.Fatalf("exit code = %d, stderr = %q", exitCode, stderr.String())
	}
}

func TestRunConvertsPublicViewerURLToRawEndpoint(t *testing.T) {
	server := markdownServer(t, "/raw/example")
	t.Setenv("MDLESS_BASE_URL", server.URL)

	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"--no-pager", server.URL + "/example"}, strings.NewReader(""), stdout, stderr)

	if exitCode != 0 {
		t.Fatalf("exit code = %d, stderr = %q", exitCode, stderr.String())
	}
}

func TestRunFetchesExternalMarkdownURLUnchanged(t *testing.T) {
	server := markdownServer(t, "/document.md")

	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"--no-pager", server.URL + "/document.md"}, strings.NewReader(""), stdout, stderr)

	if exitCode != 0 {
		t.Fatalf("exit code = %d, stderr = %q", exitCode, stderr.String())
	}
}

func TestSharePostsFileAndPrintsOnlyURL(t *testing.T) {
	path := filepath.Join(t.TempDir(), "share.md")
	if err := os.WriteFile(path, []byte(testMarkdown), 0o600); err != nil {
		t.Fatal(err)
	}

	server := shareServer(t, testMarkdown, http.StatusCreated, `{"url":"https://mdless.net/shared"}`)
	t.Setenv("MDLESS_BASE_URL", server.URL)

	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"share", path}, strings.NewReader("ignored stdin"), stdout, stderr)

	if exitCode != 0 {
		t.Fatalf("exit code = %d, stderr = %q", exitCode, stderr.String())
	}
	if stdout.String() != "https://mdless.net/shared\n" {
		t.Fatalf("stdout = %q", stdout.String())
	}
}

func TestShareReadsStdin(t *testing.T) {
	server := shareServer(t, testMarkdown, http.StatusCreated, `{"url":"https://mdless.net/shared"}`)
	t.Setenv("MDLESS_BASE_URL", server.URL)

	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"share"}, strings.NewReader(testMarkdown), stdout, stderr)

	if exitCode != 0 {
		t.Fatalf("exit code = %d, stderr = %q", exitCode, stderr.String())
	}
}

func TestShareSurfacesAPIMessage(t *testing.T) {
	server := shareServer(t, testMarkdown, http.StatusTooManyRequests, `{"message":"Too many requests"}`)
	t.Setenv("MDLESS_BASE_URL", server.URL)

	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"share"}, strings.NewReader(testMarkdown), stdout, stderr)

	if exitCode == 0 {
		t.Fatal("expected a non-zero exit code")
	}
	if !strings.Contains(stderr.String(), "Too many requests") {
		t.Fatalf("stderr = %q", stderr.String())
	}
}

func TestHelpWritesUsageToStdout(t *testing.T) {
	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"--help"}, strings.NewReader(""), stdout, stderr)

	if exitCode != 0 {
		t.Fatalf("exit code = %d", exitCode)
	}
	if !strings.Contains(stdout.String(), "mdless share") || stderr.Len() != 0 {
		t.Fatalf("stdout = %q, stderr = %q", stdout.String(), stderr.String())
	}
}

func TestRunRejectsMultipleInputs(t *testing.T) {
	stdout, stderr := new(bytes.Buffer), new(bytes.Buffer)
	exitCode := Run([]string{"first.md", "second.md"}, strings.NewReader(""), stdout, stderr)

	if exitCode == 0 {
		t.Fatal("expected a non-zero exit code")
	}
}

func markdownServer(t *testing.T, expectedPath string) *httptest.Server {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(response http.ResponseWriter, request *http.Request) {
		if request.URL.Path != expectedPath {
			t.Errorf("path = %q, want %q", request.URL.Path, expectedPath)
		}
		response.Header().Set("Content-Type", "text/markdown; charset=utf-8")
		_, _ = io.WriteString(response, testMarkdown)
	}))
	t.Cleanup(server.Close)
	return server
}

func shareServer(t *testing.T, expectedBody string, status int, responseBody string) *httptest.Server {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(response http.ResponseWriter, request *http.Request) {
		if request.Method != http.MethodPost || request.URL.Path != "/api/link" {
			t.Errorf("request = %s %s", request.Method, request.URL.Path)
		}
		body, err := io.ReadAll(request.Body)
		if err != nil {
			t.Error(err)
		}
		if string(body) != expectedBody {
			t.Errorf("body = %q, want %q", string(body), expectedBody)
		}
		response.Header().Set("Content-Type", "application/json")
		response.WriteHeader(status)
		_, _ = fmt.Fprint(response, responseBody)
	}))
	t.Cleanup(server.Close)
	return server
}
