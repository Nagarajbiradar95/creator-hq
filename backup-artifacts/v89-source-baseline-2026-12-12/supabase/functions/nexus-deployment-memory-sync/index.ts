Deno.serve((request: Request) => {
  return new Response(
    JSON.stringify({
      error: "function_retired",
      message: "Deployment memory sync has been temporarily disabled. Restore the backed-up function source to re-enable it."
    }),
    {
      status: 410,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store"
      }
    }
  );
});
