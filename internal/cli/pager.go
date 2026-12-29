package cli

import (
	"io"
	"os"
	"os/exec"
	"strings"
)

func isTerminalWriter(writer io.Writer) bool {
	file, ok := writer.(*os.File)
	if !ok {
		return false
	}
	info, err := file.Stat()
	return err == nil && info.Mode()&os.ModeCharDevice != 0
}

func hasPager() bool {
	_, err := exec.LookPath("less")
	return err == nil
}

func page(output string, stdout io.Writer, stderr io.Writer) error {
	command := exec.Command("less", "-R", "-F", "-X")
	command.Stdin = strings.NewReader(output)
	command.Stdout = stdout
	command.Stderr = stderr
	return command.Run()
}
