using Microsoft.AspNetCore.Mvc;
namespace AdmissionsTracker.Controllers;
public sealed class HomeController : Controller
{
    [HttpGet("/")] public IActionResult Index() => View();
}
