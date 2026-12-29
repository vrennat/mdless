package cli

import (
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

const maxRemoteDocumentBytes = 10 * 1024 * 1024

func readViewInput(args []string, stdin io.Reader, baseURL string) (string, error) {
	if len(args) == 0 || args[0] == "-" {
		return readStdin(stdin)
	}

	input := args[0]
	if isHTTPURL(input) {
		return fetchMarkdown(rawDocumentURL(input, baseURL))
	}

	info, err := os.Stat(input)
	if err == nil {
		if info.IsDir() {
			return "", fmt.Errorf("%s is a directory", input)
		}
		content, readErr := os.ReadFile(input)
		if readErr != nil {
			return "", fmt.Errorf("reading %s: %w", input, readErr)
		}
		return requireContent(content)
	}
	if !errors.Is(err, os.ErrNotExist) {
		return "", fmt.Errorf("opening %s: %w", input, err)
	}

	if strings.ContainsAny(input, `/\\`) || filepath.Ext(input) != "" {
		return "", fmt.Errorf("file not found: %s", input)
	}
	return fetchMarkdown(baseURL + "/raw/" + url.PathEscape(input))
}

func readShareInput(args []string, stdin io.Reader) (string, error) {
	if len(args) > 1 {
		return "", errors.New("share expects one file or stdin")
	}
	if len(args) == 0 || args[0] == "-" {
		return readStdin(stdin)
	}

	content, err := os.ReadFile(args[0])
	if err != nil {
		return "", fmt.Errorf("reading %s: %w", args[0], err)
	}
	return requireContent(content)
}

func readStdin(stdin io.Reader) (string, error) {
	if file, ok := stdin.(*os.File); ok {
		info, err := file.Stat()
		if err == nil && info.Mode()&os.ModeCharDevice != 0 {
			return "", errors.New("no input; provide a file, slug, URL, or pipe markdown on stdin")
		}
	}

	content, err := io.ReadAll(stdin)
	if err != nil {
		return "", fmt.Errorf("reading stdin: %w", err)
	}
	return requireContent(content)
}

func requireContent(content []byte) (string, error) {
	if len(strings.TrimSpace(string(content))) == 0 {
		return "", errors.New("input is empty")
	}
	return string(content), nil
}

func isHTTPURL(value string) bool {
	parsed, err := url.Parse(value)
	return err == nil && (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.Host != ""
}

func rawDocumentURL(input string, baseURL string) string {
	parsed, err := url.Parse(input)
	if err != nil {
		return input
	}
	base, err := url.Parse(baseURL)
	if err != nil || !strings.EqualFold(parsed.Host, base.Host) {
		return input
	}

	segments := strings.Split(strings.Trim(parsed.Path, "/"), "/")
	switch {
	case len(segments) == 1 && segments[0] != "":
		parsed.Path = "/raw/" + segments[0]
	case len(segments) == 3 && segments[0] == "api" && segments[1] == "link":
		parsed.Path = "/raw/" + segments[2]
	}
	parsed.RawQuery = ""
	parsed.Fragment = ""
	return parsed.String()
}
