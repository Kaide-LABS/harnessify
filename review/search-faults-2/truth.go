// Calls in Go files by Go's own parser. go run truth.go <repo> < paths
package main

import ("bufio"; "encoding/json"; "fmt"; "go/ast"; "go/parser"; "go/token"; "os")

func main() {
	in := bufio.NewScanner(os.Stdin); out := bufio.NewWriter(os.Stdout); defer out.Flush()
	put := func(v ...any) { b, _ := json.Marshal(v); fmt.Fprintln(out, string(b)) }
	for in.Scan() {
		p := in.Text(); fs := token.NewFileSet(); f, err := parser.ParseFile(fs, os.Args[1]+"/"+p, nil, 0)
		if err != nil { put(p); continue }
		ast.Inspect(f, func(n ast.Node) bool {
			if c, ok := n.(*ast.CallExpr); ok { x := c.Fun
				if i, ok := x.(*ast.IndexExpr); ok { x = i.X } else if i, ok := x.(*ast.IndexListExpr); ok { x = i.X }
				if s, ok := x.(*ast.SelectorExpr); ok { x = s.Sel }
				if id, ok := x.(*ast.Ident); ok { put(p, fs.Position(id.Pos()).Line, id.Name, "call") } }
			return true })
	}
}
