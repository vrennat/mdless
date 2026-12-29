package cli

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/charmbracelet/glamour"
	"github.com/charmbracelet/glamour/styles"
)

const defaultBaseURL = "https://mdless.net"

// Run executes the mdless command and returns its process exit code.
func Run(args []string, stdin io.Reader, stdout io.Writer, stderr io.Writer) int {
	if len(args) == 1 && (args[0] == "-h" || args[0] == "--help") {
		writeUsage(stdout)
		return 0
	}

	flags := flag.NewFlagSet("mdless", flag.ContinueOnError)
	flags.SetOutput(stderr)
	flags.Usage = func() { writeUsage(stderr) }
	noPager := flags.Bool("no-pager", false, "write rendered markdown directly to stdout")

	if err := flags.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}

	baseURL := strings.TrimRight(envOrDefault("MDLESS_BASE_URL", defaultBaseURL), "/")
	positional := flags.Args()
	if len(positional) > 0 && positional[0] == "share" {
		return runShare(positional[1:], stdin, stdout, stderr, baseURL)
	}

	if len(positional) > 1 {
		return fail(stderr, "expected one file, slug, or URL")
	}

	content, err := readViewInput(positional, stdin, baseURL)
	if err != nil {
		return fail(stderr, err.Error())
	}

	isTerminal := isTerminalWriter(stdout)
	rendered, err := renderMarkdown(content, isTerminal)
	if err != nil {
		return fail(stderr, fmt.Sprintf("rendering markdown: %v", err))
	}

	if !*noPager && isTerminal && hasPager() {
		if err := page(rendered, stdout, stderr); err == nil {
			return 0
		}
	}

	if _, err := io.WriteString(stdout, rendered); err != nil {
		return fail(stderr, fmt.Sprintf("writing output: %v", err))
	}
	return 0
}

func renderMarkdown(content string, isTerminal bool) (string, error) {
	style := glamour.WithStandardStyle(styles.NoTTYStyle)
	if isTerminal {
		style = glamour.WithAutoStyle()
	}
	renderer, err := glamour.NewTermRenderer(style, glamour.WithWordWrap(100))
	if err != nil {
		return "", err
	}
	return renderer.Render(content)
}

func writeUsage(writer io.Writer) {
	fmt.Fprintln(writer, "Usage:")
	fmt.Fprintln(writer, "  mdless [--no-pager] <file|slug|url|->")
	fmt.Fprintln(writer, "  mdless share <file|->")
}

func envOrDefault(key string, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func fail(stderr io.Writer, message string) int {
	fmt.Fprintln(stderr, "mdless:", message)
	return 1
}
